/**
 * In-memory implementation of every port (DATA_DRIVER=memory), persisted to a
 * JSON file. Used for local development without Supabase and for tests.
 * Mirrors the SQL view `library_items` by joining entries with media.
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  LibraryStats,
  MatchStatus,
  MediaMetadata,
  MetadataSource,
  Paginated,
  Profile,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";
import { ConflictError, NotFoundError } from "../lib/errors";
import { basicNormalize } from "../lib/text";
import { entrySearchText, entryToRow, mediaToRow, titleFromRow, toCard } from "./mappers";
import type {
  EntryInsert,
  EntryPatch,
  EntryRepository,
  FranchiseNode,
  ImportLine,
  ImportRef,
  ImportRepository,
  ImportSummary,
  LegacyRepository,
  MediaRepository,
  ProfileRepository,
} from "./ports";
import { computeStats } from "./stats";

type Row = Record<string, unknown>;

export interface MemoryUser {
  id: string;
  email: string;
  passwordHash: string;
}

interface Tables {
  users: MemoryUser[];
  profiles: Profile[];
  media: Row[];
  entries: Row[];
  imports: (ImportSummary & { userId: string })[];
  lines: (ImportLine & { userId: string })[];
}

const ENTRY_DEFAULTS: Row = {
  media_id: null,
  status: "pending",
  title_override: null,
  raw_input: null,
  import_key: null,
  search_queries: [],
  format_hint: null,
  year_hint: null,
  match_status: "unprocessed",
  match_confidence: null,
  match_candidates: [],
  merged_inputs: [],
  legacy_rating: null,
  legacy_votes: null,
  personal_rating: null,
  favorite: false,
  notes: null,
  progress: null,
  finished_at: null,
  sort_order: null,
};

export class MemoryDb {
  t: Tables = { users: [], profiles: [], media: [], entries: [], imports: [], lines: [] };

  constructor(private readonly file?: string) {
    if (file && existsSync(file)) this.t = { ...this.t, ...JSON.parse(readFileSync(file, "utf8")) };
  }

  save() {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.t));
  }

  /** Equivalent of the `library_items` view row for an entry. */
  view(e: Row): Row {
    const m = e.media_id ? this.t.media.find((x) => x.id === e.media_id) : undefined;
    const override = e.title_override as string | null;
    const legacy = e.legacy_rating as number | null;
    return {
      ...e,
      kind: m?.kind ?? "unknown",
      format: m?.format ?? null,
      title_display: override ?? m?.title_display ?? e.label,
      title_secondary: override ? (m?.title_display ?? null) : (m?.title_secondary ?? null),
      title_romaji: m?.title_romaji ?? null,
      title_english: m?.title_english ?? null,
      title_native: m?.title_native ?? null,
      title_spanish: m?.title_spanish ?? null,
      synopsis: m?.synopsis ?? null,
      genres: m?.genres ?? [],
      year: m?.year ?? null,
      season: m?.season ?? null,
      episodes: m?.episodes ?? null,
      duration: m?.duration ?? null,
      studios: m?.studios ?? [],
      score: m?.score ?? (legacy !== null && legacy !== undefined ? legacy * 20 : null),
      score_source: m?.score != null ? m?.source : legacy != null ? "legacy" : null,
      popularity: m?.popularity ?? null,
      cover_url: m?.cover_url ?? null,
      cover_color: m?.cover_color ?? null,
      banner_url: m?.banner_url ?? null,
      source: m?.source ?? null,
      external_id: m?.external_id ?? null,
      tmdb_media_type: m?.tmdb_media_type ?? null,
      site_url: m?.site_url ?? null,
      related_external_ids: m?.related_external_ids ?? [],
      franchise_key: m?.franchise_key ?? null,
      search_text: `${e.search_text ?? ""} ${m?.search_text ?? ""}`,
    };
  }
}

export class MemoryEntryRepository implements EntryRepository {
  constructor(private readonly db: MemoryDb) {}

  private rows(userId: string) {
    return this.db.t.entries.filter((e) => e.user_id === userId).map((e) => this.db.view(e));
  }

  async list(userId: string, f: TitleFilters): Promise<Paginated<TitleCard>> {
    const term = f.q ? basicNormalize(f.q) : "";
    let items = this.rows(userId)
      .map(titleFromRow)
      .filter(
        (t) =>
          (!f.status || t.status === f.status) &&
          (!f.kind || t.kind === f.kind) &&
          (!f.format || t.format === f.format) &&
          (!f.genres?.length || f.genres.every((g) => t.genres.includes(g))) &&
          (!f.yearFrom || (t.year !== null && t.year >= f.yearFrom)) &&
          (!f.yearTo || (t.year !== null && t.year <= f.yearTo)) &&
          (!f.favorite || t.favorite) &&
          (!f.needsReview || t.matchStatus === "needs_review" || t.matchStatus === "not_found"),
      );
    if (term) {
      const texts = new Map(this.rows(userId).map((r) => [String(r.id), String(r.search_text)]));
      items = items.filter((t) => texts.get(t.id)?.includes(term));
    }
    const nl = (a: number | null, b: number | null, dir: 1 | -1) =>
      a === null && b === null ? 0 : a === null ? 1 : b === null ? -1 : (a - b) * dir;
    items.sort((a, b) => {
      switch (f.sort) {
        case "score":
          return nl(a.score, b.score, -1) || nl(a.popularity, b.popularity, -1);
        case "popularity":
          return nl(a.popularity, b.popularity, -1);
        case "year_desc":
          return nl(a.year, b.year, -1) || nl(a.score, b.score, -1);
        case "year_asc":
          return nl(a.year, b.year, 1) || nl(a.score, b.score, -1);
        case "title":
          return a.titleDisplay.localeCompare(b.titleDisplay);
        case "recent":
          return b.updatedAt.localeCompare(a.updatedAt);
        case "rating":
          return nl(a.personalRating, b.personalRating, -1) || nl(a.score, b.score, -1);
      }
    });
    const total = items.length;
    const from = (f.page - 1) * f.limit;
    return {
      items: items.slice(from, from + f.limit).map(toCard),
      total,
      page: f.page,
      limit: f.limit,
      hasMore: from + f.limit < total,
    };
  }

  async get(id: string) {
    const e = this.db.t.entries.find((x) => x.id === id);
    return e ? titleFromRow(this.db.view(e)) : null;
  }

  async findByMedia(userId: string, mediaId: string) {
    const e = this.db.t.entries.find((x) => x.user_id === userId && x.media_id === mediaId);
    return e ? titleFromRow(this.db.view(e)) : null;
  }

  async findByFranchise(userId: string, key: string) {
    return this.rows(userId)
      .filter((r) => r.franchise_key === key)
      .map(titleFromRow)
      .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.titleDisplay.localeCompare(b.titleDisplay))
      .map(toCard);
  }

  private assertUnique(userId: string, row: Row, selfId?: string) {
    for (const e of this.db.t.entries) {
      if (e.id === selfId || e.user_id !== userId) continue;
      if (row.media_id && e.media_id === row.media_id) throw new ConflictError("Registro duplicado");
      if (row.import_key && e.import_key === row.import_key) throw new ConflictError("Registro duplicado");
    }
  }

  async create(input: EntryInsert) {
    const now = new Date().toISOString();
    const row: Row = {
      ...ENTRY_DEFAULTS,
      ...entryToRow(input),
      id: randomUUID(),
      search_text: entrySearchText(input),
      created_at: now,
      updated_at: now,
    };
    this.assertUnique(input.userId, row);
    this.db.t.entries.push(row);
    this.db.save();
    return (await this.get(row.id as string)) as Title;
  }

  async update(id: string, patch: EntryPatch) {
    const e = this.db.t.entries.find((x) => x.id === id);
    if (!e) throw new NotFoundError();
    const next: Row = { ...e, ...entryToRow(patch), updated_at: new Date().toISOString() };
    this.assertUnique(String(e.user_id), next, id);
    next.search_text = entrySearchText({
      label: next.label as string,
      rawInput: next.raw_input as string,
      titleOverride: next.title_override as string,
    });
    Object.assign(e, next);
    this.db.save();
    return (await this.get(id)) as Title;
  }

  async delete(id: string) {
    this.db.t.entries = this.db.t.entries.filter((e) => e.id !== id);
    this.db.save();
  }

  async insertMany(inputs: EntryInsert[]) {
    let n = 0;
    for (const input of inputs) {
      const exists = this.db.t.entries.some((e) => e.user_id === input.userId && input.importKey && e.import_key === input.importKey);
      if (exists) continue;
      const now = new Date().toISOString();
      this.db.t.entries.push({
        ...ENTRY_DEFAULTS,
        ...entryToRow(input),
        id: randomUUID(),
        search_text: entrySearchText(input),
        created_at: now,
        updated_at: now,
      });
      n++;
    }
    this.db.save();
    return n;
  }

  async nextUnprocessed(userId: string, limit: number) {
    const order = { pending: 0, watching: 1, watched: 2, dropped: 3 } as Record<string, number>;
    return this.db.t.entries
      .filter((e) => e.user_id === userId && e.match_status === "unprocessed")
      .sort((a, b) => order[String(a.status)] - order[String(b.status)] || Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
      .slice(0, limit)
      .map((e) => titleFromRow(this.db.view(e)));
  }

  async requeue(userId: string, from: MatchStatus[]) {
    let n = 0;
    for (const e of this.db.t.entries) {
      if (e.user_id === userId && from.includes(e.match_status as MatchStatus)) {
        e.match_status = "unprocessed";
        n++;
      }
    }
    this.db.save();
    return n;
  }

  async count(userId: string) {
    return this.db.t.entries.filter((e) => e.user_id === userId).length;
  }

  async stats(userId: string): Promise<LibraryStats> {
    return computeStats(this.rows(userId).map(titleFromRow));
  }

  async importRefs(userId: string): Promise<ImportRef[]> {
    return this.rows(userId).map((r) => ({
      id: String(r.id),
      importKey: (r.import_key as string) ?? null,
      mergedKeys: ((r.merged_inputs ?? []) as { importKey?: string | null }[])
        .map((m) => m.importKey)
        .filter((k): k is string => Boolean(k)),
      titleDisplay: String(r.title_display),
      status: r.status as Title["status"],
      matchStatus: r.match_status as MatchStatus,
    }));
  }
}

export class MemoryMediaRepository implements MediaRepository {
  constructor(private readonly db: MemoryDb) {}

  async upsert(meta: MediaMetadata, display: { title: string; secondary: string | null }) {
    const row = mediaToRow(meta, display);
    const existing = this.db.t.media.find((m) => m.source === meta.source && m.external_id === meta.externalId);
    if (existing) {
      Object.assign(existing, row);
      this.db.save();
      return String(existing.id);
    }
    const id = randomUUID();
    this.db.t.media.push({ ...row, id, franchise_key: null });
    this.db.save();
    return id;
  }

  async upsertMany(items: { meta: MediaMetadata; display: { title: string; secondary: string | null } }[]) {
    const out = new Map<string, string>();
    for (const x of items) out.set(`${x.meta.source}:${x.meta.externalId}`, await this.upsert(x.meta, x.display));
    return out;
  }

  async findIdByExternal(source: MetadataSource, externalId: string) {
    const m = this.db.t.media.find((x) => x.source === source && x.external_id === externalId);
    return m ? String(m.id) : null;
  }

  async franchiseNodes(): Promise<FranchiseNode[]> {
    return this.db.t.media
      .filter((m) => m.source === "anilist")
      .map((m) => ({
        id: String(m.id),
        externalId: String(m.external_id),
        relatedExternalIds: (m.related_external_ids as string[]) ?? [],
        franchiseKey: (m.franchise_key as string) ?? null,
      }));
  }

  async setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]) {
    for (const u of updates) {
      const m = this.db.t.media.find((x) => x.id === u.id);
      if (m) m.franchise_key = u.franchiseKey;
    }
    this.db.save();
  }
}

export class MemoryProfileRepository implements ProfileRepository {
  constructor(private readonly db: MemoryDb) {}
  async get(id: string) {
    return this.db.t.profiles.find((p) => p.id === id) ?? null;
  }
  async getByUsername(username: string) {
    return this.db.t.profiles.find((p) => p.username === username.toLowerCase()) ?? null;
  }
  async create(p: Profile) {
    if (this.db.t.profiles.some((x) => x.username === p.username)) throw new ConflictError("Nombre de usuario en uso");
    this.db.t.profiles.push(p);
    this.db.save();
    return p;
  }
  async update(id: string, patch: Partial<Omit<Profile, "id">>) {
    const p = this.db.t.profiles.find((x) => x.id === id);
    if (!p) throw new NotFoundError();
    if (patch.username && this.db.t.profiles.some((x) => x.id !== id && x.username === patch.username)) {
      throw new ConflictError("Nombre de usuario en uso");
    }
    Object.assign(p, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    this.db.save();
    return p;
  }
}

export class MemoryImportRepository implements ImportRepository {
  constructor(private readonly db: MemoryDb) {}
  async create(userId: string, label: string, lines: ImportLine[]) {
    const id = randomUUID();
    this.db.t.imports.push({ id, userId, label, lineCount: lines.length, createdAt: new Date().toISOString() });
    let inserted = 0;
    for (const l of lines) {
      if (this.db.t.lines.some((x) => x.userId === userId && x.importKey === l.importKey)) continue;
      this.db.t.lines.push({ ...l, userId });
      inserted++;
    }
    this.db.save();
    return { id, inserted };
  }
  async lines(userId: string) {
    return this.db.t.lines.filter((l) => l.userId === userId);
  }
  async list(userId: string) {
    return this.db.t.imports
      .filter((i) => i.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ id, label, lineCount, createdAt }) => ({ id, label, lineCount, createdAt }));
  }
}

export class MemoryLegacyRepository implements LegacyRepository {
  async hasData() {
    return false;
  }
  async all() {
    return [];
  }
}
