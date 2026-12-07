/**
 * Text helpers for fuzzy title matching. Pure functions, unit-tested.
 */

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6" };
const ORDINAL = /^(\d+)(st|nd|rd|th|ra|da|nda|do|ta|to|era|ro|a|o)$/;
const NOISE = new Set([
  "season",
  "temporada",
  "temp",
  "seson",
  "the",
  "tv",
  "anime",
  "serie",
  "series",
  "animation",
  "a",
  "el",
  "la",
  "los",
  "las",
]);

/** Lowercase, strip accents/punctuation; used for search columns. */
export function basicNormalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[×✕]/g, "x")
    .replace(/&/g, " and ")
    .replace(/½/g, " 1/2 ")
    // Keep Greek letters and math symbols: "Ω", "∽", "∬" often mark a season.
    .replace(/[^a-z0-9぀-ヿ一-鿿가-힯Ͱ-Ͽ∀-⋿/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Aggressive normalization for comparing romanized titles. */
export function matchNormalize(input: string): string {
  const tokens = basicNormalize(input)
    .replace(/\//g, " ")
    .split(" ")
    .filter(Boolean)
    .map((t) => {
      if (ROMAN[t]) return ROMAN[t];
      const ord = t.match(ORDINAL);
      if (ord) return ord[1];
      return t
        .replace(/ou/g, "o")
        .replace(/oo/g, "o")
        .replace(/uu/g, "u")
        .replace(/ei/g, "e")
        .replace(/aa/g, "a")
        .replace(/ii/g, "i");
    })
    .map((t) => (t === "wo" ? "o" : t))
    .filter((t) => !NOISE.has(t));
  return tokens.join(" ");
}

function bigrams(s: string): Map<string, number> {
  const map = new Map<string, number>();
  const compact = s.replace(/\s+/g, "");
  if (compact.length < 2) {
    if (compact) map.set(compact, 1);
    return map;
  }
  for (let i = 0; i < compact.length - 1; i++) {
    const bg = compact.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

/** Sørensen–Dice on character bigrams (0–1). */
export function diceCoefficient(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigrams(a);
  const B = bigrams(b);
  let inter = 0;
  let sizeA = 0;
  let sizeB = 0;
  for (const v of A.values()) sizeA += v;
  for (const v of B.values()) sizeB += v;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) ?? 0);
  return (2 * inter) / (sizeA + sizeB);
}

/** Season markers: numbers plus symbols like Ω or ∽. */
function numbers(s: string): string {
  return (s.match(/\d+|[\u0370-\u03ff\u2200-\u22ff]/g) ?? []).sort().join(",");
}

/**
 * Similarity between a user query and a candidate title (0–1).
 * Penalizes mismatched numbers so "Season 2" doesn't match season 1.
 */
export function titleSimilarity(query: string, candidate: string): number {
  const q = matchNormalize(query);
  const c = matchNormalize(candidate);
  if (!q || !c) return 0;
  let sim = diceCoefficient(q, c);
  // Prefix bonus: user often types a truncated title.
  if (c.startsWith(q) && q.length >= 8) sim = Math.max(sim, 0.9 * Math.min(1, q.length / c.length + 0.35));
  if (numbers(q) !== numbers(c)) sim *= 0.72;
  return Math.round(sim * 1000) / 1000;
}

/** Best similarity of a query against several names of a candidate. */
export function bestSimilarity(query: string, names: (string | null | undefined)[]): number {
  let best = 0;
  for (const n of names) {
    if (!n) continue;
    const s = titleSimilarity(query, n);
    if (s > best) best = s;
  }
  return best;
}

const STOP = new Set(["no", "wa", "ga", "to", "ni", "de", "o", "wo", "na", "of", "and", "in", "x"]);

function tokens(s: string): string[] {
  return matchNormalize(s)
    .split(" ")
    .filter((t) => t && !STOP.has(t) && (t.length >= 3 || /[^a-z0-9]/.test(t)));
}

/**
 * Distinctive words of the query that none of the candidate's names contain
 * (e.g. "memory snow" vs plain "Re:Zero"). Numbers are handled elsewhere.
 */
export function missingTokens(query: string, names: (string | null | undefined)[]): string[] {
  const pool = new Set(names.filter(Boolean).flatMap((n) => tokens(n as string)));
  const poolList = [...pool];
  return tokens(query).filter((t) => {
    if (/^\d+$/.test(t)) return false;
    if (pool.has(t)) return false;
    // Tolerate spelling variants ("okarimashu" vs "okarishimasu").
    return !poolList.some((p) => diceCoefficient(t, p) >= 0.7);
  });
}
