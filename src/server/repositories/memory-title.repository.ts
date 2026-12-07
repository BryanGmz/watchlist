import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  LibraryStats,
  MetadataSource,
  Paginated,
  Title,
  TitleCard,
  TitleFilters,
} from "../../shared/domain";
import { ConflictError, NotFoundError } from "../lib/errors";
import { basicNormalize } from "../lib/text";
import { searchTextFor, toCard } from "./title.mapper";
import type { FranchiseNode, SeedRef, TitleInsert, TitlePatch, TitleRepository } from "./title.repository";
import { computeStats } from "./stats";

const STATUS_ORDER = { pending: 0, watching: 1, watched: 2, dropped: 3 } as const;

function defaults(input: TitleInsert): Omit<Title, "id" | "createdAt" | "updatedAt"> {
  return {
    status: "pending",
    kind: "unknown",
    format: null,
    titleSecondary: null,
    titleRomaji: null,
    titleEnglish: null,
    titleNative: null,
    titleSpanish: null,
    synopsis: null,
    genres: [],
    year: null,
    season: null,
    episodes: null,
    duration: null,
    studios: [],
    score: null,
    scoreSource: null,
    popularity: null,
    coverUrl: null,
    coverColor: null,
    bannerUrl: null,
    source: null,
    externalId: null,
    tmdbMediaType: null,
    siteUrl: null,
    relatedExternalIds: [],
    franchiseKey: null,
    matchStatus: "unprocessed",
    matchConfidence: null,
    matchCandidates: [],
    searchQueries: [],
    formatHint: null,
    yearHint: null,
    rawInput: null,
    seedKey: null,
    mergedInputs: [],
    legacyRating: null,
    legacyVotes: null,
    personalRating: null,
    favorite: false,
    notes: null,
    progress: null,
    finishedAt: null,
    sortOrder: null,
    ...input,
  };
}

/**
 * In-memory repository (DATA_DRIVER=memory) for local development and tests.
 * Optionally persisted to a JSON file so dev reloads keep data.
 */
export class MemoryTitleRepository implements TitleRepository {
  private rows = new Map<string, Title & { searchText: string }>();

  constructor(private readonly file?: string) {
    if (file && existsSync(file)) {
      const data = JSON.parse(readFileSync(file, "utf8")) as (Title & { searchText: string })[];
      for (const r of data) this.rows.set(r.id, r);
    }
  }

  private persist() {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify([...this.rows.values()]));
  }

  private assertUnique(t: Partial<Title>, selfId?: string) {
    if (!t.source || !t.externalId) return;
    for (const r of this.rows.values()) {
      if (r.id !== selfId && r.source === t.source && r.externalId === t.externalId) {
        throw new ConflictError("Registro duplicado");
      }
    }
  }

  async list(f: TitleFilters): Promise<Paginated<TitleCard>> {
    const term = f.q ? basicNormalize(f.q) : "";
    let items = [...this.rows.values()].filter(
      (t) =>
        (!f.status || t.status === f.status) &&
        (!f.kind || t.kind === f.kind) &&
        (!f.format || t.format === f.format) &&
        (!f.genres?.length || f.genres.every((g) => t.genres.includes(g))) &&
        (!f.yearFrom || (t.year !== null && t.year >= f.yearFrom)) &&
        (!f.yearTo || (t.year !== null && t.year <= f.yearTo)) &&
        (!f.favorite || t.favorite) &&
        (!f.needsReview || t.matchStatus === "needs_review" || t.matchStatus === "not_found") &&
        (!term || t.searchText.includes(term)),
    );
    const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) =>
      a === null && b === null ? 0 : a === null ? 1 : b === null ? -1 : (a - b) * dir;
    items.sort((a, b) => {
      switch (f.sort) {
        case "score":
          return nullsLast(a.score, b.score, -1) || nullsLast(a.popularity, b.popularity, -1);
        case "popularity":
          return nullsLast(a.popularity, b.popularity, -1);
        case "year_desc":
          return nullsLast(a.year, b.year, -1) || nullsLast(a.score, b.score, -1);
        case "year_asc":
          return nullsLast(a.year, b.year, 1) || nullsLast(a.score, b.score, -1);
        case "title":
          return a.titleDisplay.localeCompare(b.titleDisplay);
        case "recent":
          return b.updatedAt.localeCompare(a.updatedAt);
        case "rating":
          return nullsLast(a.personalRating, b.personalRating, -1) || nullsLast(a.score, b.score, -1);
      }
    });
    const total = items.length;
    const from = (f.page - 1) * f.limit;
    items = items.slice(from, from + f.limit);
    return { items: items.map(toCard), total, page: f.page, limit: f.limit, hasMore: from + f.limit < total };
  }

  async getById(id: string) {
    return this.rows.get(id) ?? null;
  }

  async findByExternal(source: MetadataSource, externalId: string) {
    for (const r of this.rows.values()) if (r.source === source && r.externalId === externalId) return r;
    return null;
  }

  async findByFranchise(key: string) {
    return [...this.rows.values()]
      .filter((r) => r.franchiseKey === key)
      .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.titleDisplay.localeCompare(b.titleDisplay))
      .map(toCard);
  }

  async create(input: TitleInsert) {
    this.assertUnique(input);
    const now = new Date().toISOString();
    const t = { ...defaults(input), id: randomUUID(), createdAt: now, updatedAt: now };
    const row = { ...t, searchText: searchTextFor(t) };
    this.rows.set(t.id, row);
    this.persist();
    return row;
  }

  async update(id: string, patch: TitlePatch) {
    const cur = this.rows.get(id);
    if (!cur) throw new NotFoundError();
    this.assertUnique({ ...cur, ...patch }, id);
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const next = { ...cur, ...clean, updatedAt: new Date().toISOString() };
    next.searchText = searchTextFor(next);
    this.rows.set(id, next);
    this.persist();
    return next;
  }

  async delete(id: string) {
    this.rows.delete(id);
    this.persist();
  }

  async insertSeed(entries: TitleInsert[]) {
    const keys = new Set([...this.rows.values()].map((r) => r.seedKey));
    let n = 0;
    for (const e of entries) {
      if (e.seedKey && keys.has(e.seedKey)) continue;
      const now = new Date().toISOString();
      const t = { ...defaults(e), id: randomUUID(), createdAt: now, updatedAt: now };
      this.rows.set(t.id, { ...t, searchText: searchTextFor(t) });
      n++;
    }
    this.persist();
    return n;
  }

  async nextUnprocessed(limit: number) {
    return [...this.rows.values()]
      .filter((r) => r.matchStatus === "unprocessed")
      .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .slice(0, limit);
  }

  async requeue(from: Title["matchStatus"][]) {
    let n = 0;
    for (const r of this.rows.values()) {
      if (from.includes(r.matchStatus)) {
        r.matchStatus = "unprocessed";
        n++;
      }
    }
    this.persist();
    return n;
  }

  async anilistFranchiseNodes(): Promise<FranchiseNode[]> {
    return [...this.rows.values()]
      .filter((r) => r.source === "anilist" && r.externalId)
      .map((r) => ({
        id: r.id,
        externalId: r.externalId as string,
        relatedExternalIds: r.relatedExternalIds,
        franchiseKey: r.franchiseKey,
      }));
  }

  async setFranchiseKeys(updates: { id: string; franchiseKey: string | null }[]) {
    for (const u of updates) {
      const r = this.rows.get(u.id);
      if (r) r.franchiseKey = u.franchiseKey;
    }
    this.persist();
  }

  async seedRefs(): Promise<SeedRef[]> {
    return [...this.rows.values()].map((r) => ({
      id: r.id,
      seedKey: r.seedKey,
      mergedSeedKeys: (r.mergedInputs ?? []).map((m) => m.seedKey).filter((k): k is string => Boolean(k)),
      titleDisplay: r.titleDisplay,
      status: r.status,
      matchStatus: r.matchStatus,
    }));
  }

  async stats(): Promise<LibraryStats> {
    return computeStats([...this.rows.values()]);
  }
}
