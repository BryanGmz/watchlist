import "server-only";
import type { MediaFormat, MediaKind, MediaMetadata, MergedInput } from "../../shared/domain";
import type { AuthUser } from "../auth/gateway";
import { ValidationError } from "../lib/errors";
import type { EntryInsert, EntryRepository, ImportLine, ImportRepository, LegacyRepository, MediaRepository } from "../repositories/ports";
import type { FranchiseService } from "./franchise.service";
import type { StoredLine } from "./import.service";

export type LegacySeedEntry = StoredLine & { seedKey: string };

type Row = Record<string, unknown>;
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const s = (v: unknown) => (v === null || v === undefined ? null : String(v));

export function metaFromLegacy(r: Row): MediaMetadata {
  const scoreSource = s(r.score_source);
  return {
    source: r.source as MediaMetadata["source"],
    externalId: String(r.external_id),
    tmdbMediaType: (r.tmdb_media_type as MediaMetadata["tmdbMediaType"]) ?? null,
    kind: (r.kind as MediaKind) ?? "unknown",
    format: (r.format as MediaFormat) ?? null,
    titleRomaji: s(r.title_romaji),
    titleEnglish: s(r.title_english),
    titleNative: s(r.title_native),
    titleSpanish: s(r.title_spanish),
    synonyms: [],
    synopsis: s(r.synopsis),
    genres: arr(r.genres),
    year: n(r.year),
    season: s(r.season),
    episodes: n(r.episodes),
    duration: n(r.duration),
    studios: arr(r.studios),
    score: scoreSource === "anilist" || scoreSource === "tmdb" ? n(r.score) : null,
    popularity: n(r.popularity),
    coverUrl: s(r.cover_url),
    coverColor: s(r.cover_color),
    bannerUrl: s(r.banner_url),
    siteUrl: s(r.site_url),
    relatedExternalIds: arr(r.related_external_ids),
  };
}

/**
 * Moves the pre-multiuser library (table `titles`) into the owner's account.
 * Only the email in LEGACY_OWNER_EMAIL can do it, and only into an empty list.
 */
export class LegacyService {
  constructor(
    private readonly legacy: LegacyRepository,
    private readonly entries: EntryRepository,
    private readonly media: MediaRepository,
    private readonly imports: ImportRepository,
    private readonly franchises: FranchiseService,
    private readonly ownerEmail: string | undefined,
    private readonly loadSeed: () => Promise<LegacySeedEntry[]>,
  ) {}

  async available(user: AuthUser | null): Promise<boolean> {
    if (!user?.email || !this.ownerEmail) return false;
    if (user.email.toLowerCase() !== this.ownerEmail.trim().toLowerCase()) return false;
    if (!(await this.legacy.hasData())) return false;
    return (await this.entries.count(user.id)) === 0;
  }

  async claim(user: AuthUser) {
    if (!(await this.available(user))) throw new ValidationError("No hay una biblioteca anterior disponible para esta cuenta");
    const [rows, seed] = await Promise.all([this.legacy.all(), this.loadSeed()]);

    // 1) Original lines, so "Verificar mi lista" works (including lines lost to old merges).
    const lines: ImportLine[] = seed.map((e) => ({
      importKey: e.seedKey,
      list: e.status,
      rawInput: e.rawInput,
      payload: e as unknown as Record<string, unknown>,
      sortOrder: e.sortOrder,
    }));
    await this.imports.create(user.id, `Lista original · ${lines.length} líneas`, lines);

    // 2) Catalog rows (shared)
    const withMedia = rows.filter((r) => r.source && r.external_id);
    const ids = await this.media.upsertMany(
      withMedia.map((r) => ({
        meta: metaFromLegacy(r),
        display: { title: String(r.title_display), secondary: s(r.title_secondary) },
      })),
    );

    // 3) The user's entries
    const seedByKey = new Map(seed.map((e) => [e.seedKey, e]));
    const inserts: EntryInsert[] = rows.map((r) => {
      const seedKey = s(r.seed_key);
      const merged = ((r.merged_inputs as { rawInput: string | null; seedKey?: string | null; status: string }[]) ?? []).map(
        (m): MergedInput => ({ rawInput: m.rawInput, importKey: m.seedKey ?? null, status: m.status as MergedInput["status"] }),
      );
      return {
        userId: user.id,
        label: (seedKey && seedByKey.get(seedKey)?.label) || String(r.title_display),
        mediaId: r.source && r.external_id ? (ids.get(`${r.source}:${r.external_id}`) ?? null) : null,
        status: r.status as EntryInsert["status"],
        rawInput: s(r.raw_input),
        importKey: seedKey,
        searchQueries: arr(r.search_queries),
        formatHint: (r.format_hint as MediaFormat) ?? null,
        yearHint: n(r.year_hint),
        matchStatus: r.match_status as EntryInsert["matchStatus"],
        matchConfidence: n(r.match_confidence),
        matchCandidates: (r.match_candidates as EntryInsert["matchCandidates"]) ?? [],
        mergedInputs: merged,
        legacyRating: n(r.legacy_rating),
        legacyVotes: n(r.legacy_votes),
        personalRating: n(r.personal_rating),
        favorite: Boolean(r.favorite),
        notes: s(r.notes),
        progress: n(r.progress),
        finishedAt: s(r.finished_at),
        sortOrder: n(r.sort_order),
      };
    });
    const inserted = await this.entries.insertMany(inserts);
    await this.franchises.recompute();
    return { entries: inserted, lines: lines.length };
  }
}
