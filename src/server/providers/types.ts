import type { MediaMetadata } from "../../shared/domain";

export interface SearchRequest {
  key: string;
  query: string;
}

/** Anime catalog (AniList). Supports batching many searches in one call. */
export interface AnimeProvider {
  searchMany(requests: SearchRequest[], perQuery?: number): Promise<Record<string, MediaMetadata[]>>;
  getById(id: string): Promise<MediaMetadata | null>;
}

/** General movies/series catalog (TMDB). */
export interface GeneralProvider {
  readonly enabled: boolean;
  search(query: string): Promise<MediaMetadata[]>;
  getById(mediaType: "movie" | "tv", id: string): Promise<MediaMetadata | null>;
}
