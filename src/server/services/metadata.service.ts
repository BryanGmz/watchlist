import "server-only";
import type { MatchCandidate, MatchStatus, MediaMetadata } from "../../shared/domain";
import type { SourceRef } from "../../shared/schemas";
import { NotFoundError } from "../lib/errors";
import { bestSimilarity } from "../lib/text";
import type { AnimeProvider, GeneralProvider, SearchRequest } from "../providers/types";
import {
  decide,
  MATCH_THRESHOLD,
  rank,
  toCandidate,
  type MatchContext,
  type RankedResult,
} from "./matching";

export interface Resolution {
  status: MatchStatus;
  best: MediaMetadata | null;
  confidence: number | null;
  candidates: MatchCandidate[];
}

const MAX_QUERIES = 3;

/** Orchestrates AniList + TMDB to identify titles. */
export class MetadataService {
  constructor(
    private readonly anime: AnimeProvider,
    private readonly general: GeneralProvider,
  ) {}

  async resolveMany(entries: { id: string; ctx: MatchContext }[]): Promise<Map<string, Resolution>> {
    // 1) AniList, batched in a single GraphQL request.
    const requests: SearchRequest[] = entries.flatMap((e) =>
      e.ctx.queries.slice(0, MAX_QUERIES).map((query, i) => ({ key: `${e.id}|${i}`, query })),
    );
    const anilist = await this.anime.searchMany(requests);
    const ranked = new Map<string, RankedResult[]>();
    for (const e of entries) {
      const metas = e.ctx.queries.slice(0, MAX_QUERIES).flatMap((_, i) => anilist[`${e.id}|${i}`] ?? []);
      ranked.set(e.id, rank(e.ctx, metas));
    }

    // 2) TMDB for weak matches (Spanish titles, non-anime, etc.)
    const viaNative: { entryId: string; tmdb: RankedResult; req: SearchRequest }[] = [];
    if (this.general.enabled) {
      for (const e of entries) {
        const current = ranked.get(e.id) ?? [];
        if ((current[0]?.confidence ?? 0) >= MATCH_THRESHOLD) continue;
        const tmdbMetas: MediaMetadata[] = [];
        for (const q of e.ctx.queries.slice(0, 2)) tmdbMetas.push(...(await this.general.search(q)));
        const tmdbRanked = rank(e.ctx, tmdbMetas);
        ranked.set(e.id, [...current, ...tmdbRanked]);
        // Japanese animation found on TMDB: look it up on AniList by its original title.
        const anime = tmdbRanked.find((r) => r.meta.kind === "anime" && r.confidence >= 0.6 && r.meta.titleNative);
        if (anime) {
          viaNative.push({
            entryId: e.id,
            tmdb: anime,
            req: { key: `${e.id}|native`, query: anime.meta.titleNative as string },
          });
        }
      }
    }

    // 3) Second AniList pass for TMDB-detected anime.
    if (viaNative.length) {
      const res = await this.anime.searchMany(viaNative.map((v) => v.req), 3);
      for (const v of viaNative) {
        const extra: RankedResult[] = (res[v.req.key] ?? []).map((meta) => {
          const sim = bestSimilarity(v.tmdb.meta.titleNative as string, [meta.titleNative, meta.titleRomaji]);
          const yearOk = !meta.year || !v.tmdb.meta.year || Math.abs(meta.year - v.tmdb.meta.year) <= 1;
          // Prefer AniList data for anime: slight bonus over the TMDB confidence.
          const confidence = yearOk && sim >= 0.8 ? Math.min(1, v.tmdb.confidence + 0.02) : v.tmdb.confidence * sim * 0.9;
          return { meta, confidence: Math.round(confidence * 1000) / 1000 };
        });
        const merged = [...(ranked.get(v.entryId) ?? []), ...extra].sort((a, b) => b.confidence - a.confidence);
        ranked.set(v.entryId, merged);
      }
    }

    // 4) Decide + hydrate TMDB details for the winner.
    const out = new Map<string, Resolution>();
    for (const e of entries) {
      const list = (ranked.get(e.id) ?? []).sort((a, b) => b.confidence - a.confidence);
      const { status, best } = decide(list);
      let meta = best?.meta ?? null;
      if (meta?.source === "tmdb" && meta.tmdbMediaType) {
        meta = (await this.general.getById(meta.tmdbMediaType, meta.externalId)) ?? meta;
      }
      out.set(e.id, {
        status,
        best: meta,
        confidence: Math.min(1, best?.confidence ?? list[0]?.confidence ?? 0) || null,
        candidates: list.slice(0, 6).map((r) => toCandidate(r.meta, r.confidence)),
      });
    }
    return out;
  }

  async search(q: string, scope: "all" | "anime" | "other"): Promise<MatchCandidate[]> {
    const ctx: MatchContext = { queries: [q], formatHint: null, yearHint: null };
    const [anilist, tmdb] = await Promise.all([
      scope === "other" ? Promise.resolve({ q: [] as MediaMetadata[] }) : this.anime.searchMany([{ key: "q", query: q }], 8),
      scope === "anime" ? Promise.resolve([] as MediaMetadata[]) : this.general.search(q),
    ]);
    // Keep provider relevance order, nudged by similarity.
    const a = (anilist.q ?? []).map((m, i) => ({ m, s: rank(ctx, [m])[0].confidence - i * 0.01 }));
    // Hide TMDB duplicates of anime already on AniList.
    const t = tmdb
      .filter((m) => scope !== "all" || m.kind !== "anime" || a.length === 0)
      .map((m, i) => ({ m, s: rank(ctx, [m])[0].confidence - i * 0.01 }));
    return [...a, ...t]
      .sort((x, y) => y.s - x.s)
      .slice(0, 12)
      .map(({ m, s }) => toCandidate(m, Math.max(0, Math.round(s * 1000) / 1000)));
  }

  async fetch(ref: SourceRef): Promise<MediaMetadata> {
    const meta =
      ref.source === "anilist"
        ? await this.anime.getById(ref.externalId)
        : await this.general.getById(ref.tmdbMediaType ?? "movie", ref.externalId);
    if (!meta) throw new NotFoundError("No se encontró ese título en el catálogo");
    return meta;
  }
}
