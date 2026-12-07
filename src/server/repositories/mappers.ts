import type { MediaMetadata, Title, TitleCard } from "../../shared/domain";
import { basicNormalize } from "../lib/text";
import type { EntryFields, EntryPatch } from "./ports";

type Row = Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

const ENTRY_COLUMNS: Record<keyof EntryFields, string> = {
  mediaId: "media_id",
  status: "status",
  label: "label",
  titleOverride: "title_override",
  rawInput: "raw_input",
  importKey: "import_key",
  searchQueries: "search_queries",
  formatHint: "format_hint",
  yearHint: "year_hint",
  matchStatus: "match_status",
  matchConfidence: "match_confidence",
  matchCandidates: "match_candidates",
  mergedInputs: "merged_inputs",
  legacyRating: "legacy_rating",
  legacyVotes: "legacy_votes",
  personalRating: "personal_rating",
  favorite: "favorite",
  notes: "notes",
  progress: "progress",
  finishedAt: "finished_at",
  sortOrder: "sort_order",
};

export function entrySearchText(e: { label?: string | null; rawInput?: string | null; titleOverride?: string | null }) {
  return basicNormalize([e.label, e.rawInput, e.titleOverride].filter(Boolean).join(" | "));
}

export function mediaSearchText(m: MediaMetadata, display: string) {
  return basicNormalize(
    [display, m.titleRomaji, m.titleEnglish, m.titleNative, m.titleSpanish, ...m.synonyms].filter(Boolean).join(" | "),
  );
}

export function entryToRow(patch: EntryPatch & { userId?: string }): Row {
  const row: Row = {};
  if (patch.userId) row.user_id = patch.userId;
  for (const [k, v] of Object.entries(patch)) {
    const col = ENTRY_COLUMNS[k as keyof EntryFields];
    if (col && v !== undefined) row[col] = v;
  }
  return row;
}

export function mediaToRow(m: MediaMetadata, display: { title: string; secondary: string | null }): Row {
  return {
    source: m.source,
    external_id: m.externalId,
    tmdb_media_type: m.tmdbMediaType ?? null,
    kind: m.kind,
    format: m.format,
    title_display: display.title,
    title_secondary: display.secondary,
    title_romaji: m.titleRomaji,
    title_english: m.titleEnglish,
    title_native: m.titleNative,
    title_spanish: m.titleSpanish,
    search_text: mediaSearchText(m, display.title),
    synopsis: m.synopsis,
    genres: m.genres,
    year: m.year,
    season: m.season,
    episodes: m.episodes,
    duration: m.duration,
    studios: m.studios,
    score: m.score,
    popularity: m.popularity,
    cover_url: m.coverUrl,
    cover_color: m.coverColor,
    banner_url: m.bannerUrl,
    site_url: m.siteUrl,
    related_external_ids: m.relatedExternalIds,
  };
}

export const CARD_COLUMNS = [
  "id",
  "status",
  "kind",
  "format",
  "title_display",
  "title_secondary",
  "genres",
  "year",
  "episodes",
  "score",
  "score_source",
  "cover_url",
  "cover_color",
  "match_status",
  "personal_rating",
  "favorite",
  "progress",
  "franchise_key",
].join(",");

/** Row of the `library_items` view (or its in-memory equivalent) → Title. */
export function titleFromRow(r: Row): Title {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    mediaId: str(r.media_id),
    label: String(r.label ?? r.title_display ?? ""),
    status: r.status as Title["status"],
    kind: (r.kind as Title["kind"]) ?? "unknown",
    format: (r.format as Title["format"]) ?? null,
    titleDisplay: String(r.title_display ?? r.label ?? ""),
    titleSecondary: str(r.title_secondary),
    titleRomaji: str(r.title_romaji),
    titleEnglish: str(r.title_english),
    titleNative: str(r.title_native),
    titleSpanish: str(r.title_spanish),
    synopsis: str(r.synopsis),
    genres: (r.genres as string[]) ?? [],
    year: num(r.year),
    season: str(r.season),
    episodes: num(r.episodes),
    duration: num(r.duration),
    studios: (r.studios as string[]) ?? [],
    score: num(r.score),
    scoreSource: (r.score_source as Title["scoreSource"]) ?? null,
    popularity: num(r.popularity),
    coverUrl: str(r.cover_url),
    coverColor: str(r.cover_color),
    bannerUrl: str(r.banner_url),
    source: (r.source as Title["source"]) ?? null,
    externalId: str(r.external_id),
    tmdbMediaType: (r.tmdb_media_type as Title["tmdbMediaType"]) ?? null,
    siteUrl: str(r.site_url),
    relatedExternalIds: (r.related_external_ids as string[]) ?? [],
    franchiseKey: str(r.franchise_key),
    matchStatus: (r.match_status as Title["matchStatus"]) ?? "unprocessed",
    matchConfidence: num(r.match_confidence),
    matchCandidates: (r.match_candidates as Title["matchCandidates"]) ?? [],
    searchQueries: (r.search_queries as string[]) ?? [],
    formatHint: (r.format_hint as Title["formatHint"]) ?? null,
    yearHint: num(r.year_hint),
    rawInput: str(r.raw_input),
    importKey: str(r.import_key),
    mergedInputs: (r.merged_inputs as Title["mergedInputs"]) ?? [],
    legacyRating: num(r.legacy_rating),
    legacyVotes: num(r.legacy_votes),
    personalRating: num(r.personal_rating),
    favorite: Boolean(r.favorite),
    notes: str(r.notes),
    progress: num(r.progress),
    finishedAt: str(r.finished_at),
    sortOrder: num(r.sort_order),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function cardFromRow(r: Row): TitleCard {
  return toCard(titleFromRow(r));
}

export function toCard(t: Title): TitleCard {
  return {
    id: t.id,
    status: t.status,
    kind: t.kind,
    format: t.format,
    titleDisplay: t.titleDisplay,
    titleSecondary: t.titleSecondary,
    genres: t.genres,
    year: t.year,
    episodes: t.episodes,
    score: t.score,
    scoreSource: t.scoreSource,
    coverUrl: t.coverUrl,
    coverColor: t.coverColor,
    matchStatus: t.matchStatus,
    personalRating: t.personalRating,
    favorite: t.favorite,
    progress: t.progress,
    franchiseKey: t.franchiseKey,
  };
}
