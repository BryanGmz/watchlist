import type { Title, TitleCard } from "../../shared/domain";
import { basicNormalize } from "../lib/text";
import type { TitlePatch } from "./title.repository";

/** camelCase domain field -> snake_case column */
const COLUMN: Record<keyof Omit<Title, "id" | "createdAt" | "updatedAt">, string> = {
  status: "status",
  kind: "kind",
  format: "format",
  titleDisplay: "title_display",
  titleSecondary: "title_secondary",
  titleRomaji: "title_romaji",
  titleEnglish: "title_english",
  titleNative: "title_native",
  titleSpanish: "title_spanish",
  synopsis: "synopsis",
  genres: "genres",
  year: "year",
  season: "season",
  episodes: "episodes",
  duration: "duration",
  studios: "studios",
  score: "score",
  scoreSource: "score_source",
  popularity: "popularity",
  coverUrl: "cover_url",
  coverColor: "cover_color",
  bannerUrl: "banner_url",
  source: "source",
  externalId: "external_id",
  tmdbMediaType: "tmdb_media_type",
  siteUrl: "site_url",
  relatedExternalIds: "related_external_ids",
  franchiseKey: "franchise_key",
  matchStatus: "match_status",
  matchConfidence: "match_confidence",
  matchCandidates: "match_candidates",
  searchQueries: "search_queries",
  formatHint: "format_hint",
  yearHint: "year_hint",
  rawInput: "raw_input",
  seedKey: "seed_key",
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

type Row = Record<string, unknown>;

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function searchTextFor(t: Partial<Title>): string {
  return basicNormalize(
    [t.titleDisplay, t.titleSecondary, t.titleRomaji, t.titleEnglish, t.titleNative, t.titleSpanish, t.rawInput]
      .filter(Boolean)
      .join(" | "),
  );
}

export function toRow(patch: TitlePatch): Row {
  const row: Row = {};
  for (const [k, v] of Object.entries(patch)) {
    const col = COLUMN[k as keyof typeof COLUMN];
    if (col && v !== undefined) row[col] = v;
  }
  return row;
}

export function fromRow(r: Row): Title {
  return {
    id: r.id as string,
    status: r.status as Title["status"],
    kind: r.kind as Title["kind"],
    format: (r.format as Title["format"]) ?? null,
    titleDisplay: r.title_display as string,
    titleSecondary: (r.title_secondary as string) ?? null,
    titleRomaji: (r.title_romaji as string) ?? null,
    titleEnglish: (r.title_english as string) ?? null,
    titleNative: (r.title_native as string) ?? null,
    titleSpanish: (r.title_spanish as string) ?? null,
    synopsis: (r.synopsis as string) ?? null,
    genres: (r.genres as string[]) ?? [],
    year: num(r.year),
    season: (r.season as string) ?? null,
    episodes: num(r.episodes),
    duration: num(r.duration),
    studios: (r.studios as string[]) ?? [],
    score: num(r.score),
    scoreSource: (r.score_source as Title["scoreSource"]) ?? null,
    popularity: num(r.popularity),
    coverUrl: (r.cover_url as string) ?? null,
    coverColor: (r.cover_color as string) ?? null,
    bannerUrl: (r.banner_url as string) ?? null,
    source: (r.source as Title["source"]) ?? null,
    externalId: (r.external_id as string) ?? null,
    tmdbMediaType: (r.tmdb_media_type as Title["tmdbMediaType"]) ?? null,
    siteUrl: (r.site_url as string) ?? null,
    relatedExternalIds: (r.related_external_ids as string[]) ?? [],
    franchiseKey: (r.franchise_key as string) ?? null,
    matchStatus: r.match_status as Title["matchStatus"],
    matchConfidence: num(r.match_confidence),
    matchCandidates: (r.match_candidates as Title["matchCandidates"]) ?? [],
    searchQueries: (r.search_queries as string[]) ?? [],
    formatHint: (r.format_hint as Title["formatHint"]) ?? null,
    yearHint: num(r.year_hint),
    rawInput: (r.raw_input as string) ?? null,
    seedKey: (r.seed_key as string) ?? null,
    mergedInputs: (r.merged_inputs as Title["mergedInputs"]) ?? [],
    legacyRating: num(r.legacy_rating),
    legacyVotes: num(r.legacy_votes),
    personalRating: num(r.personal_rating),
    favorite: Boolean(r.favorite),
    notes: (r.notes as string) ?? null,
    progress: num(r.progress),
    finishedAt: (r.finished_at as string) ?? null,
    sortOrder: num(r.sort_order),
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

export function cardFromRow(r: Row): TitleCard {
  return {
    id: r.id as string,
    status: r.status as TitleCard["status"],
    kind: r.kind as TitleCard["kind"],
    format: (r.format as TitleCard["format"]) ?? null,
    titleDisplay: r.title_display as string,
    titleSecondary: (r.title_secondary as string) ?? null,
    genres: (r.genres as string[]) ?? [],
    year: num(r.year),
    episodes: num(r.episodes),
    score: num(r.score),
    scoreSource: (r.score_source as TitleCard["scoreSource"]) ?? null,
    coverUrl: (r.cover_url as string) ?? null,
    coverColor: (r.cover_color as string) ?? null,
    matchStatus: r.match_status as TitleCard["matchStatus"],
    personalRating: num(r.personal_rating),
    favorite: Boolean(r.favorite),
    progress: num(r.progress),
    franchiseKey: (r.franchise_key as string) ?? null,
  };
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
