/**
 * Pure matching + mapping rules. No I/O. Unit-tested.
 */
import type { MatchCandidate, MatchStatus, MediaFormat, MediaMetadata, Title } from "../../shared/domain";
import { bestSimilarity } from "../lib/text";
import type { TitlePatch } from "../repositories/title.repository";

export const MATCH_THRESHOLD = 0.85;
export const REVIEW_THRESHOLD = 0.55;

export interface MatchContext {
  queries: string[];
  formatHint: MediaFormat | null;
  yearHint: number | null;
}

export function namesOf(m: MediaMetadata): string[] {
  return [m.titleRomaji, m.titleEnglish, m.titleNative, m.titleSpanish, ...m.synonyms].filter(
    (x): x is string => Boolean(x),
  );
}

const MOVIE_LIKE = new Set<MediaFormat>(["MOVIE"]);
const SERIES_LIKE = new Set<MediaFormat>(["TV", "TV_SHORT", "ONA"]);
const EXTRA_LIKE = new Set<MediaFormat>(["OVA", "SPECIAL", "ONA"]);

function formatAdjustment(hint: MediaFormat | null, actual: MediaFormat | null): number {
  if (!actual) return 0;
  if (!hint) {
    // Without a hint, users usually mean the main series/movie.
    if (SERIES_LIKE.has(actual) || MOVIE_LIKE.has(actual)) return 0.02;
    if (actual === "MUSIC") return -0.1;
    return -0.02;
  }
  if (hint === actual) return 0.06;
  if (EXTRA_LIKE.has(hint) && EXTRA_LIKE.has(actual)) return 0.03;
  if (MOVIE_LIKE.has(hint) !== MOVIE_LIKE.has(actual)) return -0.12;
  return -0.05;
}

export function confidenceFor(ctx: MatchContext, m: MediaMetadata): number {
  const names = namesOf(m);
  let best = 0;
  for (const q of ctx.queries) best = Math.max(best, bestSimilarity(q, names));
  let c = best + formatAdjustment(ctx.formatHint, m.format);
  if (ctx.yearHint && m.year) {
    const diff = Math.abs(ctx.yearHint - m.year);
    c += diff === 0 ? 0.04 : diff === 1 ? 0 : -0.1;
  }
  return Math.max(0, Math.min(1, Math.round(c * 1000) / 1000));
}

export function toCandidate(m: MediaMetadata, confidence: number): MatchCandidate {
  const { display, secondary } = displayTitles(m);
  return {
    source: m.source,
    externalId: m.externalId,
    tmdbMediaType: m.tmdbMediaType ?? null,
    title: display,
    subtitle: secondary,
    year: m.year,
    format: m.format,
    kind: m.kind,
    coverUrl: m.coverUrl,
    score: m.score,
    confidence,
  };
}

export interface RankedResult {
  meta: MediaMetadata;
  confidence: number;
}

/** Dedupes by source+id keeping the highest confidence, sorted desc. */
export function rank(ctx: MatchContext, metas: MediaMetadata[]): RankedResult[] {
  const byId = new Map<string, RankedResult>();
  for (const meta of metas) {
    const key = `${meta.source}:${meta.externalId}`;
    const confidence = confidenceFor(ctx, meta);
    const prev = byId.get(key);
    if (!prev || prev.confidence < confidence) byId.set(key, { meta, confidence });
  }
  return [...byId.values()].sort(
    (a, b) => b.confidence - a.confidence || (b.meta.popularity ?? 0) - (a.meta.popularity ?? 0),
  );
}

export function decide(ranked: RankedResult[]): { status: MatchStatus; best: RankedResult | null } {
  const best = ranked[0] ?? null;
  if (!best) return { status: "not_found", best: null };
  const second = ranked[1];
  const clearWinner = !second || best.confidence - second.confidence >= 0.03 || best.confidence >= 0.97;
  if (best.confidence >= MATCH_THRESHOLD && clearWinner) return { status: "matched", best };
  if (best.confidence >= REVIEW_THRESHOLD) return { status: "needs_review", best };
  return { status: "not_found", best: null };
}

/**
 * Picks the big and small titles. For anime: the English title when it is
 * noticeably shorter than the romaji (long light-novel names), else romaji.
 * For TMDB: Spanish title big, original small.
 */
export function displayTitles(m: MediaMetadata): { display: string; secondary: string | null } {
  const pick = (big: string | null | undefined, small: string | null | undefined) => {
    const display = big || small || "Sin título";
    const secondary = small && small.toLowerCase() !== display.toLowerCase() ? small : null;
    return { display, secondary };
  };
  if (m.source === "tmdb") return pick(m.titleSpanish, m.titleNative ?? m.titleEnglish);
  const romaji = m.titleRomaji;
  const english = m.titleEnglish;
  if (english && romaji && english.length <= romaji.length * 0.8) return pick(english, romaji);
  if (romaji) return pick(romaji, english ?? m.titleNative);
  return pick(english, m.titleNative);
}

/** Converts provider metadata into a repository patch for an existing title. */
export function metadataPatch(m: MediaMetadata, current?: Pick<Title, "legacyRating" | "score" | "scoreSource">): TitlePatch {
  const { display, secondary } = displayTitles(m);
  const legacyScore = current?.legacyRating ? Math.round(current.legacyRating * 20) : null;
  const score = m.score ?? legacyScore;
  return {
    kind: m.kind,
    format: m.format,
    titleDisplay: display,
    titleSecondary: secondary,
    titleRomaji: m.titleRomaji,
    titleEnglish: m.titleEnglish,
    titleNative: m.titleNative,
    titleSpanish: m.titleSpanish,
    synopsis: m.synopsis,
    genres: m.genres,
    year: m.year,
    season: m.season,
    episodes: m.episodes,
    duration: m.duration,
    studios: m.studios,
    score,
    scoreSource: m.score !== null ? m.source : legacyScore !== null ? "legacy" : null,
    popularity: m.popularity,
    coverUrl: m.coverUrl,
    coverColor: m.coverColor,
    bannerUrl: m.bannerUrl,
    source: m.source,
    externalId: m.externalId,
    tmdbMediaType: m.tmdbMediaType ?? null,
    siteUrl: m.siteUrl,
    relatedExternalIds: m.relatedExternalIds,
  };
}

/** Merge rule when two library entries are the same title. */
export function mergeUserFields(target: Title, other: Title): TitlePatch {
  const priority = { watched: 3, watching: 2, dropped: 1, pending: 0 } as const;
  const status = priority[other.status] > priority[target.status] ? other.status : target.status;
  const notes = [target.notes, other.notes].filter(Boolean);
  return {
    status,
    favorite: target.favorite || other.favorite,
    personalRating: target.personalRating ?? other.personalRating,
    notes: notes.length ? Array.from(new Set(notes)).join(" · ") : null,
    progress: status === "watching" ? Math.max(target.progress ?? 0, other.progress ?? 0) || null : target.progress,
    legacyRating: target.legacyRating ?? other.legacyRating,
    legacyVotes: target.legacyVotes ?? other.legacyVotes,
    finishedAt: target.finishedAt ?? other.finishedAt,
  };
}
