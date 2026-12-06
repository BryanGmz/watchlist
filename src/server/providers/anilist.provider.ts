import "server-only";
import type { MediaFormat, MediaMetadata } from "../../shared/domain";
import { ProviderError, RateLimitedError } from "../lib/errors";
import { mapAniListGenres } from "./genres";
import type { AnimeProvider, SearchRequest } from "./types";

const ENDPOINT = "https://graphql.anilist.co";
const RELATION_TYPES = new Set(["PREQUEL", "SEQUEL", "PARENT", "SIDE_STORY", "SPIN_OFF", "SUMMARY"]);

const MEDIA_FRAGMENT = /* GraphQL */ `
fragment M on Media {
  id
  title { romaji english native }
  synonyms
  format
  season
  seasonYear
  startDate { year }
  episodes
  duration
  genres
  averageScore
  meanScore
  popularity
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  siteUrl
  countryOfOrigin
  studios(isMain: true) { nodes { name } }
  relations { edges { relationType(version: 2) node { id type } } }
}`;

interface AniListMedia {
  id: number;
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms: string[] | null;
  format: string | null;
  season: string | null;
  seasonYear: number | null;
  startDate: { year: number | null } | null;
  episodes: number | null;
  duration: number | null;
  genres: string[] | null;
  averageScore: number | null;
  meanScore: number | null;
  popularity: number | null;
  coverImage: { extraLarge: string | null; large: string | null; color: string | null } | null;
  bannerImage: string | null;
  description: string | null;
  siteUrl: string | null;
  countryOfOrigin: string | null;
  studios: { nodes: { name: string }[] } | null;
  relations: { edges: { relationType: string; node: { id: number; type: string } }[] } | null;
}

const FORMATS: Record<string, MediaFormat> = {
  TV: "TV",
  TV_SHORT: "TV_SHORT",
  MOVIE: "MOVIE",
  OVA: "OVA",
  ONA: "ONA",
  SPECIAL: "SPECIAL",
  MUSIC: "MUSIC",
};

export function cleanDescription(text: string | null): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "")
    .replace(/\[Written by[^\]]*\]/gi, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned || null;
}

export function mapAniListMedia(m: AniListMedia): MediaMetadata {
  return {
    source: "anilist",
    externalId: String(m.id),
    tmdbMediaType: null,
    kind: "anime",
    format: m.format ? (FORMATS[m.format] ?? null) : null,
    titleRomaji: m.title.romaji,
    titleEnglish: m.title.english,
    titleNative: m.title.native,
    titleSpanish: null,
    synonyms: m.synonyms ?? [],
    synopsis: cleanDescription(m.description),
    genres: mapAniListGenres(m.genres),
    year: m.seasonYear ?? m.startDate?.year ?? null,
    season: m.season,
    episodes: m.episodes,
    duration: m.duration,
    studios: (m.studios?.nodes ?? []).map((s) => s.name),
    score: m.averageScore ?? m.meanScore ?? null,
    popularity: m.popularity,
    coverUrl: m.coverImage?.extraLarge ?? m.coverImage?.large ?? null,
    coverColor: m.coverImage?.color ?? null,
    bannerUrl: m.bannerImage,
    siteUrl: m.siteUrl,
    relatedExternalIds: (m.relations?.edges ?? [])
      .filter((e) => e.node.type === "ANIME" && RELATION_TYPES.has(e.relationType))
      .map((e) => String(e.node.id)),
    originCountry: m.countryOfOrigin,
  };
}

export class AniListProvider implements AnimeProvider {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  private async gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    let res: Response;
    try {
      res = await this.fetcher(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
      });
    } catch (e) {
      throw new ProviderError("AniList", e instanceof Error ? e.message : "error de red");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new RateLimitedError((Number.isFinite(retry) ? retry : 60) * 1000 + 500, "AniList");
    }
    const json = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
    if (!res.ok || !json || json.errors?.length) {
      const msg = json?.errors?.map((e) => e.message).join("; ") ?? `HTTP ${res.status}`;
      throw new ProviderError("AniList", msg);
    }
    return json.data as T;
  }

  async searchMany(requests: SearchRequest[], perQuery = 5): Promise<Record<string, MediaMetadata[]>> {
    if (requests.length === 0) return {};
    try {
      return await this.searchChunk(requests, perQuery);
    } catch (e) {
      // AniList rejects overly complex queries: split and retry.
      if (e instanceof ProviderError && /complex/i.test(e.message) && requests.length > 1) {
        const mid = Math.ceil(requests.length / 2);
        const a = await this.searchMany(requests.slice(0, mid), perQuery);
        const b = await this.searchMany(requests.slice(mid), perQuery);
        return { ...a, ...b };
      }
      throw e;
    }
  }

  private async searchChunk(requests: SearchRequest[], perQuery: number) {
    const vars: Record<string, unknown> = { n: perQuery };
    const defs: string[] = ["$n: Int"];
    const fields: string[] = [];
    requests.forEach((r, i) => {
      vars[`q${i}`] = r.query;
      defs.push(`$q${i}: String`);
      fields.push(
        `a${i}: Page(perPage: $n) { media(search: $q${i}, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ...M } }`,
      );
    });
    const query = `query (${defs.join(", ")}) {\n${fields.join("\n")}\n}\n${MEDIA_FRAGMENT}`;
    const data = await this.gql<Record<string, { media: AniListMedia[] }>>(query, vars);
    const out: Record<string, MediaMetadata[]> = {};
    requests.forEach((r, i) => {
      out[r.key] = (data[`a${i}`]?.media ?? []).map(mapAniListMedia);
    });
    return out;
  }

  async getById(id: string): Promise<MediaMetadata | null> {
    const query = `query ($id: Int) { Media(id: $id, type: ANIME) { ...M } }\n${MEDIA_FRAGMENT}`;
    try {
      const data = await this.gql<{ Media: AniListMedia | null }>(query, { id: Number(id) });
      return data.Media ? mapAniListMedia(data.Media) : null;
    } catch (e) {
      if (e instanceof ProviderError && /not found/i.test(e.message)) return null;
      throw e;
    }
  }
}
