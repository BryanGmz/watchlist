import "server-only";
import { createHash } from "node:crypto";
import type { LibraryStats, MatchStatus, Title, TitleStatus } from "../../shared/domain";
import { parseLine, type ParsedLine } from "../import/parse-line";
import { RateLimitedError, ValidationError } from "../lib/errors";
import type { EntryInsert, EntryRepository, ImportLine, ImportRepository, ImportSummary } from "../repositories/ports";
import type { FranchiseService } from "./franchise.service";
import type { MetadataService } from "./metadata.service";
import { contextFor, type TitleService } from "./title.service";

export const MAX_IMPORT_LINES = 5000;

export type ImportList = "watched" | "pending" | "watching";

export interface BatchItemResult {
  id: string;
  input: string;
  status: MatchStatus | "merged";
  title: string;
  confidence: number | null;
}

export interface BatchResult {
  processed: number;
  remaining: number;
  retryAfterMs: number | null;
  items: BatchItemResult[];
  done: boolean;
}

export type VerifyState = "ok" | "review" | "not_found" | "unprocessed" | "merged" | "missing";

export interface VerifyItem {
  importKey: string;
  rawInput: string;
  list: TitleStatus;
  state: VerifyState;
  titleId: string | null;
  titleDisplay: string | null;
}

export interface VerifyReport {
  lines: number;
  counts: Record<VerifyState, number>;
  /** Only the lines that need attention (merged or missing). */
  items: VerifyItem[];
}

/** Stable per-user key of an original line (same formula as the legacy seed). */
export function importKeyFor(list: string, rawInput: string) {
  return createHash("sha1").update(`${list}:${rawInput.toLowerCase()}`).digest("hex").slice(0, 16);
}

export type StoredLine = ParsedLine & { sortOrder: number };

export function lineToEntry(userId: string, importKey: string, p: StoredLine): EntryInsert {
  return {
    userId,
    label: p.label,
    status: p.status,
    searchQueries: p.queries,
    formatHint: p.formatHint,
    yearHint: p.yearHint,
    legacyRating: p.legacyRating,
    legacyVotes: p.legacyVotes,
    notes: p.notes,
    progress: p.progress,
    favorite: p.favorite,
    rawInput: p.rawInput,
    importKey,
    sortOrder: p.sortOrder,
    matchStatus: "unprocessed",
  };
}

/** Each user's imports: paste a list → parse → queue → identify → verify. */
export class ImportService {
  constructor(
    private readonly entries: EntryRepository,
    private readonly imports: ImportRepository,
    private readonly titles: TitleService,
    private readonly metadata: MetadataService,
    private readonly franchises: FranchiseService,
  ) {}

  /** Parses pasted text without saving anything (preview). */
  preview(text: string, list: ImportList) {
    const parsed = this.parse(text, list);
    return {
      lines: parsed.length,
      sample: parsed.slice(0, 8).map((p) => ({ raw: p.rawInput, title: p.label, status: p.status, notes: p.notes })),
    };
  }

  private parse(text: string, list: ImportList): StoredLine[] {
    const raw = text.split(/\r?\n/);
    if (raw.length > MAX_IMPORT_LINES) throw new ValidationError(`Máximo ${MAX_IMPORT_LINES} líneas por importación`);
    const base = list === "watched" ? "watched" : "pending";
    const out: StoredLine[] = [];
    raw.forEach((line, i) => {
      const p = parseLine(line, base);
      if (!p) return;
      if (list === "watching") p.status = "watching";
      out.push({ ...p, sortOrder: i });
    });
    return out;
  }

  async createFromText(userId: string, text: string, list: ImportList, label?: string) {
    const parsed = this.parse(text, list);
    if (!parsed.length) throw new ValidationError("No encontré títulos en el texto");
    const lines: ImportLine[] = parsed.map((p) => ({
      importKey: importKeyFor(list, p.rawInput),
      list: p.status,
      rawInput: p.rawInput,
      payload: p as unknown as Record<string, unknown>,
      sortOrder: p.sortOrder,
    }));
    const names: Record<ImportList, string> = { watched: "Vistas", pending: "Pendientes", watching: "Viendo" };
    const { inserted: newLines } = await this.imports.create(
      userId,
      label?.trim() || `${names[list]} · ${parsed.length} líneas`,
      lines,
    );
    const newEntries = await this.entries.insertMany(
      lines.map((l) => lineToEntry(userId, l.importKey, l.payload as unknown as StoredLine)),
    );
    return { lines: lines.length, newLines, newEntries, alreadyImported: lines.length - newEntries };
  }

  history(userId: string): Promise<ImportSummary[]> {
    return this.imports.list(userId);
  }

  status(userId: string): Promise<LibraryStats> {
    return this.entries.stats(userId);
  }

  requeue(userId: string, statuses: MatchStatus[]): Promise<number> {
    return this.entries.requeue(userId, statuses);
  }

  async runBatch(userId: string, batchSize: number): Promise<BatchResult> {
    const batch: Title[] = await this.entries.nextUnprocessed(userId, batchSize);
    if (batch.length === 0) {
      await this.franchises.recompute();
      return { processed: 0, remaining: 0, retryAfterMs: null, items: [], done: true };
    }
    let resolutions;
    try {
      resolutions = await this.metadata.resolveMany(batch.map((t) => ({ id: t.id, ctx: contextFor(t) })));
    } catch (e) {
      if (e instanceof RateLimitedError) {
        const remaining = (await this.entries.stats(userId)).byMatch.unprocessed;
        return { processed: 0, remaining, retryAfterMs: e.retryAfterMs, items: [], done: false };
      }
      throw e;
    }
    const items: BatchItemResult[] = [];
    for (const t of batch) {
      const r = resolutions.get(t.id);
      if (!r) continue;
      const applied = await this.titles.applyResolution(t, r);
      items.push({
        id: applied.title.id,
        input: t.rawInput ?? t.label,
        status: applied.mergedInto ? "merged" : applied.title.matchStatus,
        title: applied.title.titleDisplay,
        confidence: r.confidence,
      });
    }
    const remaining = (await this.entries.stats(userId)).byMatch.unprocessed;
    if (remaining === 0) await this.franchises.recompute();
    return { processed: items.length, remaining, retryAfterMs: null, items, done: remaining === 0 };
  }

  /** Compares every imported line with what is in the user's list. */
  async verify(userId: string): Promise<VerifyReport> {
    const [lines, refs] = await Promise.all([this.imports.lines(userId), this.entries.importRefs(userId)]);
    const own = new Map<string, (typeof refs)[number]>();
    const merged = new Map<string, (typeof refs)[number]>();
    for (const r of refs) {
      if (r.importKey) own.set(r.importKey, r);
      for (const k of r.mergedKeys) merged.set(k, r);
    }
    const counts: Record<VerifyState, number> = { ok: 0, review: 0, not_found: 0, unprocessed: 0, merged: 0, missing: 0 };
    const items: VerifyItem[] = [];
    for (const l of lines) {
      const row = own.get(l.importKey);
      let state: VerifyState;
      let target = row ?? null;
      if (row) {
        state =
          row.matchStatus === "needs_review"
            ? "review"
            : row.matchStatus === "not_found"
              ? "not_found"
              : row.matchStatus === "unprocessed"
                ? "unprocessed"
                : "ok";
      } else if (merged.has(l.importKey)) {
        state = "merged";
        target = merged.get(l.importKey) ?? null;
      } else {
        state = "missing";
      }
      counts[state]++;
      if (state === "merged" || state === "missing") {
        items.push({
          importKey: l.importKey,
          rawInput: l.rawInput,
          list: l.list,
          state,
          titleId: target?.id ?? null,
          titleDisplay: target?.titleDisplay ?? null,
        });
      }
    }
    return { lines: lines.length, counts, items };
  }

  /** Puts original lines back as their own entries (missing or merged ones). */
  async restore(userId: string, keys: string[]): Promise<{ restored: number }> {
    const wanted = new Set(keys);
    const lines = (await this.imports.lines(userId)).filter((l) => wanted.has(l.importKey));
    if (!lines.length) return { restored: 0 };
    const refs = await this.entries.importRefs(userId);
    for (const r of refs) {
      if (!r.mergedKeys.some((k) => wanted.has(k))) continue;
      const host = await this.entries.get(r.id);
      if (!host) continue;
      await this.entries.update(r.id, {
        mergedInputs: host.mergedInputs.filter((m) => !m.importKey || !wanted.has(m.importKey)),
      });
    }
    const restored = await this.entries.insertMany(
      lines.map((l) => lineToEntry(userId, l.importKey, l.payload as unknown as StoredLine)),
    );
    return { restored };
  }
}
