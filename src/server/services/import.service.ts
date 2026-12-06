import "server-only";
import type { LibraryStats, MatchStatus, Title } from "../../shared/domain";
import type { ParsedLine } from "../import/parse-line";
import { RateLimitedError } from "../lib/errors";
import type { TitleInsert, TitleRepository } from "../repositories/title.repository";
import type { FranchiseService } from "./franchise.service";
import type { MetadataService } from "./metadata.service";
import { contextFor, type TitleService } from "./title.service";

export type SeedEntry = ParsedLine & { seedKey: string; sortOrder: number };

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

export function seedToInsert(e: SeedEntry): TitleInsert {
  const legacyScore = e.legacyRating ? Math.round(e.legacyRating * 20) : null;
  return {
    titleDisplay: e.label,
    status: e.status,
    searchQueries: e.queries,
    formatHint: e.formatHint,
    yearHint: e.yearHint,
    legacyRating: e.legacyRating,
    legacyVotes: e.legacyVotes,
    score: legacyScore,
    scoreSource: legacyScore !== null ? "legacy" : null,
    notes: e.notes,
    progress: e.progress,
    favorite: e.favorite,
    rawInput: e.rawInput,
    seedKey: e.seedKey,
    sortOrder: e.sortOrder,
    matchStatus: "unprocessed",
  };
}

/** Initial load + background-ish enrichment driven by the admin page. */
export class ImportService {
  constructor(
    private readonly repo: TitleRepository,
    private readonly titles: TitleService,
    private readonly metadata: MetadataService,
    private readonly franchises: FranchiseService,
    private readonly loadSeed: () => Promise<SeedEntry[]>,
  ) {}

  async seed(): Promise<{ inserted: number; total: number }> {
    const entries = await this.loadSeed();
    const inserted = await this.repo.insertSeed(entries.map(seedToInsert));
    return { inserted, total: entries.length };
  }

  status(): Promise<LibraryStats> {
    return this.repo.stats();
  }

  requeue(statuses: MatchStatus[]): Promise<number> {
    return this.repo.requeue(statuses);
  }

  async runBatch(batchSize: number): Promise<BatchResult> {
    const batch: Title[] = await this.repo.nextUnprocessed(batchSize);
    if (batch.length === 0) {
      await this.franchises.recompute();
      return { processed: 0, remaining: 0, retryAfterMs: null, items: [], done: true };
    }

    let resolutions;
    try {
      resolutions = await this.metadata.resolveMany(batch.map((t) => ({ id: t.id, ctx: contextFor(t) })));
    } catch (e) {
      if (e instanceof RateLimitedError) {
        const remaining = (await this.repo.stats()).byMatch.unprocessed;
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
        input: t.rawInput ?? t.titleDisplay,
        status: applied.mergedInto ? "merged" : applied.title.matchStatus,
        title: applied.title.titleDisplay,
        confidence: r.confidence,
      });
    }
    const remaining = (await this.repo.stats()).byMatch.unprocessed;
    if (remaining === 0) await this.franchises.recompute();
    return { processed: items.length, remaining, retryAfterMs: null, items, done: remaining === 0 };
  }
}
