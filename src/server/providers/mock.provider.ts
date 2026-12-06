import "server-only";
import type { MediaMetadata } from "../../shared/domain";
import { ANILIST_GENRES } from "./genres";
import type { AnimeProvider, GeneralProvider, SearchRequest } from "./types";

/**
 * Offline provider for local development and tests (METADATA_DRIVER=mock).
 * Deterministic pseudo-metadata derived from the query text.
 */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const COLORS = ["#e4a15d", "#5da1e4", "#e45d7a", "#5de4a8", "#a05de4", "#e4d75d", "#5d6be4"];
const GENRES = Object.values(ANILIST_GENRES);

function fake(query: string, source: "anilist" | "tmdb"): MediaMetadata {
  const h = hash(query.toLowerCase());
  const seasonal = /movie|pel[ií]cula/i.test(query);
  return {
    source,
    externalId: String(h % 900000),
    tmdbMediaType: source === "tmdb" ? "movie" : null,
    kind: source === "anilist" ? "anime" : "movie",
    format: seasonal ? "MOVIE" : (["TV", "TV", "TV", "OVA", "ONA", "MOVIE"] as const)[h % 6],
    titleRomaji: query,
    titleEnglish: h % 3 === 0 ? `${query} (EN)` : null,
    titleNative: null,
    titleSpanish: source === "tmdb" ? query : null,
    synonyms: [],
    synopsis: `Sinopsis de ejemplo para «${query}». Los datos reales llegan de AniList y TMDB cuando la app está desplegada.`,
    genres: [GENRES[h % GENRES.length], GENRES[(h >>> 4) % GENRES.length]].filter((g, i, a) => a.indexOf(g) === i),
    year: 2005 + (h % 21),
    season: null,
    episodes: 12 + (h % 14),
    duration: 24,
    studios: ["Estudio Demo"],
    score: 55 + (h % 40),
    popularity: h % 300000,
    coverUrl: null,
    coverColor: COLORS[h % COLORS.length],
    bannerUrl: null,
    siteUrl: null,
    relatedExternalIds: [],
    originCountry: "JP",
  };
}

export class MockAnimeProvider implements AnimeProvider {
  async searchMany(requests: SearchRequest[]) {
    const out: Record<string, MediaMetadata[]> = {};
    for (const r of requests) out[r.key] = hash(r.query) % 9 === 0 ? [] : [fake(r.query, "anilist")];
    return out;
  }
  async getById(id: string) {
    return { ...fake(`Anime ${id}`, "anilist"), externalId: id };
  }
}

export class MockGeneralProvider implements GeneralProvider {
  readonly enabled = true;
  async search(query: string) {
    return [fake(query, "tmdb")];
  }
  async getById(mediaType: "movie" | "tv", id: string) {
    return { ...fake(`Título ${id}`, "tmdb"), externalId: id, tmdbMediaType: mediaType };
  }
}
