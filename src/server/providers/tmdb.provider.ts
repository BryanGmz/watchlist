import "server-only";
import type { MediaMetadata } from "../../shared/domain";
import { ProviderError, RateLimitedError } from "../lib/errors";
import { mapTmdbGenres } from "./genres";
import type { GeneralProvider } from "./types";

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const LANG = "es-MX";

interface TmdbItem {
  id: number;
  media_type?: "movie" | "tv" | "person";
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  original_language?: string;
  origin_country?: string[];
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_episodes?: number | null;
  production_companies?: { name: string }[];
  networks?: { name: string }[];
}

export function isJapaneseAnimation(item: { original_language?: string; genre_ids?: number[]; genres?: { id: number }[] }) {
  const ids = item.genre_ids ?? item.genres?.map((g) => g.id) ?? [];
  return item.original_language === "ja" && ids.includes(16);
}

export function mapTmdbItem(item: TmdbItem, mediaType: "movie" | "tv"): MediaMetadata {
  const date = mediaType === "movie" ? item.release_date : item.first_air_date;
  const year = date ? Number(date.slice(0, 4)) || null : null;
  const genreIds = item.genre_ids ?? item.genres?.map((g) => g.id) ?? [];
  const anime = isJapaneseAnimation({ original_language: item.original_language, genre_ids: genreIds });
  const localized = (mediaType === "movie" ? item.title : item.name) ?? null;
  const original = (mediaType === "movie" ? item.original_title : item.original_name) ?? null;
  const votes = item.vote_count ?? 0;
  return {
    source: "tmdb",
    externalId: String(item.id),
    tmdbMediaType: mediaType,
    kind: anime ? "anime" : mediaType === "movie" ? "movie" : "series",
    format: mediaType === "movie" ? "MOVIE" : "TV",
    titleRomaji: null,
    titleEnglish: item.original_language === "en" ? original : null,
    titleNative: original,
    titleSpanish: localized,
    synonyms: [],
    synopsis: item.overview?.trim() || null,
    genres: mapTmdbGenres(genreIds),
    year,
    season: null,
    episodes: mediaType === "tv" ? (item.number_of_episodes ?? null) : 1,
    duration: mediaType === "movie" ? (item.runtime ?? null) : (item.episode_run_time?.[0] ?? null),
    studios: (item.networks ?? item.production_companies ?? []).slice(0, 3).map((c) => c.name),
    score: votes >= 5 && item.vote_average ? Math.round(item.vote_average * 10) : null,
    popularity: item.popularity ? Math.round(item.popularity * 100) : null,
    coverUrl: item.poster_path ? `${IMG}/w500${item.poster_path}` : null,
    coverColor: null,
    bannerUrl: item.backdrop_path ? `${IMG}/w1280${item.backdrop_path}` : null,
    siteUrl: `https://www.themoviedb.org/${mediaType}/${item.id}`,
    relatedExternalIds: [],
    originCountry: item.origin_country?.[0] ?? item.original_language ?? null,
  };
}

export class TmdbProvider implements GeneralProvider {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  get enabled() {
    return Boolean(this.apiKey);
  }

  private async get<T>(path: string, params: Record<string, string>): Promise<T> {
    if (!this.apiKey) throw new ProviderError("TMDB", "falta TMDB_API_KEY");
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const headers: Record<string, string> = { Accept: "application/json" };
    // v4 read access tokens are JWTs; v3 keys go in the query string.
    if (this.apiKey.startsWith("eyJ")) headers.Authorization = `Bearer ${this.apiKey}`;
    else url.searchParams.set("api_key", this.apiKey);
    let res: Response;
    try {
      res = await this.fetcher(url, { headers, cache: "no-store" });
    } catch (e) {
      throw new ProviderError("TMDB", e instanceof Error ? e.message : "error de red");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "2");
      throw new RateLimitedError(retry * 1000 + 250, "TMDB");
    }
    if (res.status === 404) return null as T;
    if (!res.ok) throw new ProviderError("TMDB", `HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  async search(query: string): Promise<MediaMetadata[]> {
    if (!this.enabled) return [];
    const data = await this.get<{ results: TmdbItem[] }>("/search/multi", {
      query,
      language: LANG,
      include_adult: "false",
      page: "1",
    });
    return (data?.results ?? [])
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .slice(0, 6)
      .map((r) => mapTmdbItem(r, r.media_type as "movie" | "tv"));
  }

  async getById(mediaType: "movie" | "tv", id: string): Promise<MediaMetadata | null> {
    if (!this.enabled) return null;
    const item = await this.get<TmdbItem | null>(`/${mediaType}/${id}`, { language: LANG });
    return item ? mapTmdbItem(item, mediaType) : null;
  }
}
