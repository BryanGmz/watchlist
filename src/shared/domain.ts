/**
 * Domain model. Framework-agnostic: no Next.js, no React, no Supabase here.
 */

export const TITLE_STATUSES = ["pending", "watching", "watched", "dropped"] as const;
export type TitleStatus = (typeof TITLE_STATUSES)[number];

export const MEDIA_KINDS = ["anime", "movie", "series", "unknown"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MATCH_STATUSES = [
  "unprocessed",
  "matched",
  "needs_review",
  "not_found",
  "manual",
] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const MEDIA_FORMATS = [
  "TV",
  "TV_SHORT",
  "MOVIE",
  "OVA",
  "ONA",
  "SPECIAL",
  "MUSIC",
] as const;
export type MediaFormat = (typeof MEDIA_FORMATS)[number];

export type MetadataSource = "anilist" | "tmdb";

export const SORT_OPTIONS = [
  "score",
  "popularity",
  "year_desc",
  "year_asc",
  "title",
  "recent",
  "rating",
] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

/** Normalized metadata coming from any provider (AniList, TMDB...). */
export interface MediaMetadata {
  source: MetadataSource;
  externalId: string;
  tmdbMediaType?: "movie" | "tv" | null;
  kind: MediaKind;
  format: MediaFormat | null;
  titleRomaji: string | null;
  titleEnglish: string | null;
  titleNative: string | null;
  titleSpanish: string | null;
  synonyms: string[];
  synopsis: string | null;
  genres: string[];
  year: number | null;
  season: string | null;
  episodes: number | null;
  duration: number | null;
  studios: string[];
  /** 0–100 */
  score: number | null;
  popularity: number | null;
  coverUrl: string | null;
  coverColor: string | null;
  bannerUrl: string | null;
  siteUrl: string | null;
  relatedExternalIds: string[];
  /** Original language/country, used for anime detection on TMDB. */
  originCountry?: string | null;
}

/** A line of the original lists that was folded into another entry. */
export interface MergedInput {
  rawInput: string | null;
  importKey: string | null;
  status: TitleStatus;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string | null;
  isPublic: boolean;
}

export interface SessionInfo {
  user: { id: string; email: string | null; name?: string | null; avatarUrl?: string | null } | null;
  profile: Profile | null;
  /** The owner's pre-multiuser library can be claimed into this account. */
  legacyAvailable: boolean;
  googleEnabled: boolean;
}

/** A library item: one user's entry joined with the shared catalog media. */
export interface Title {
  id: string;
  userId: string;
  mediaId: string | null;
  /** The user's own text for the title (used until identified). */
  label: string;
  status: TitleStatus;
  kind: MediaKind;
  format: MediaFormat | null;
  titleDisplay: string;
  titleSecondary: string | null;
  titleRomaji: string | null;
  titleEnglish: string | null;
  titleNative: string | null;
  titleSpanish: string | null;
  synopsis: string | null;
  genres: string[];
  year: number | null;
  season: string | null;
  episodes: number | null;
  duration: number | null;
  studios: string[];
  score: number | null;
  scoreSource: "anilist" | "tmdb" | "legacy" | null;
  popularity: number | null;
  coverUrl: string | null;
  coverColor: string | null;
  bannerUrl: string | null;
  source: MetadataSource | null;
  externalId: string | null;
  tmdbMediaType: "movie" | "tv" | null;
  siteUrl: string | null;
  relatedExternalIds: string[];
  franchiseKey: string | null;
  matchStatus: MatchStatus;
  matchConfidence: number | null;
  matchCandidates: MatchCandidate[];
  searchQueries: string[];
  formatHint: MediaFormat | null;
  yearHint: number | null;
  rawInput: string | null;
  importKey: string | null;
  mergedInputs: MergedInput[];
  legacyRating: number | null;
  legacyVotes: number | null;
  personalRating: number | null;
  favorite: boolean;
  notes: string | null;
  progress: number | null;
  finishedAt: string | null;
  sortOrder: number | null;
  createdAt: string;
  updatedAt: string;
}

/** Light candidate stored for the review queue / shown in search. */
export interface MatchCandidate {
  source: MetadataSource;
  externalId: string;
  tmdbMediaType?: "movie" | "tv" | null;
  title: string;
  subtitle: string | null;
  year: number | null;
  format: MediaFormat | null;
  kind: MediaKind;
  coverUrl: string | null;
  score: number | null;
  confidence: number;
}

/** Card-sized projection used by the listing endpoint. */
export type TitleCard = Pick<
  Title,
  | "id"
  | "status"
  | "kind"
  | "format"
  | "titleDisplay"
  | "titleSecondary"
  | "genres"
  | "year"
  | "episodes"
  | "score"
  | "scoreSource"
  | "coverUrl"
  | "coverColor"
  | "matchStatus"
  | "personalRating"
  | "favorite"
  | "progress"
  | "franchiseKey"
>;

export interface TitleFilters {
  status?: TitleStatus;
  q?: string;
  genres?: string[];
  kind?: MediaKind;
  format?: MediaFormat;
  yearFrom?: number;
  yearTo?: number;
  favorite?: boolean;
  needsReview?: boolean;
  sort: SortOption;
  page: number;
  limit: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface LibraryStats {
  byStatus: Record<TitleStatus, number>;
  byMatch: Record<MatchStatus, number>;
  byKind: Record<MediaKind, number>;
  genres: { genre: string; count: number }[];
  watchedGenres: { genre: string; count: number }[];
  byYear: { year: number; count: number }[];
  averageScoreWatched: number | null;
  averagePersonalRating: number | null;
  favorites: number;
  total: number;
  yearRange: { min: number | null; max: number | null };
}

/** Status precedence when two entries turn out to be the same title. */
export const STATUS_PRIORITY: Record<TitleStatus, number> = {
  watched: 3,
  watching: 2,
  dropped: 1,
  pending: 0,
};
