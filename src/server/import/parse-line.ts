import type { MediaFormat, TitleStatus } from "../../shared/domain";

/**
 * Turns one free-form line from the user's lists into a structured entry:
 * clean search queries + hints (year/format) + legacy rating + notes.
 * Pure function, unit-tested.
 */
export interface ParsedLine {
  rawInput: string;
  /** Display name until metadata arrives. */
  label: string;
  /** Search queries, most specific first. */
  queries: string[];
  formatHint: MediaFormat | null;
  yearHint: number | null;
  legacyRating: number | null;
  legacyVotes: number | null;
  notes: string | null;
  progress: number | null;
  favorite: boolean;
  status: TitleStatus;
}

const NOTE_HINTS =
  /\b(no es|de mis favoritos|pero|te cagas|quede|qued[eé]|recomendable|cuenta la|historia|cap\b|caps\b|capitulo|emisi[oó]n|precuela|secuela|paralela|primera|segunda|tercera|alternativa|manga|especial un|solo capitulo|serie original|vive solo)\b/i;

const RATING_RE = /(?:^|[\s(\-–])([1-5])\.(\d)?\s*[-–]?\s*(\d{2,6})?\s*\)?[\s*]*[-–]?\s*$/;

function formatFromText(text: string): MediaFormat | null {
  const t = text.toLowerCase();
  if (/\b(pel[ií]cula|movie|gekijouban|film)\b/.test(t)) return "MOVIE";
  if (/\bonas?\b/.test(t)) return "ONA";
  if (/\bovas?\b/.test(t)) return "OVA";
  if (/\b(specials?|especial(es)?)\b/.test(t)) return "SPECIAL";
  if (/^\s*tv\s*$/.test(t)) return "TV";
  return null;
}

const ORDINALS_ES: Record<string, string> = {
  primera: "1",
  segunda: "2",
  tercera: "3",
  cuarta: "4",
};

function englishOrdinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

/** "2 temporada", "2da season", "3ERA TEMP", "2nda" -> "2nd Season". */
function normalizeSeasonWords(s: string): string {
  return s
    .replace(
      /\b(\d+)\s*(?:ra|da|nda|era|ta|to|do|ro|nd|rd|th|st)?\.?\s*(?:temporada|temp\.?|season|seson)\b/gi,
      (_, n) => `${englishOrdinal(Number(n))} Season`,
    )
    .replace(/\b(\d+)(?:nda|da|era|ra)\b/gi, (_, n) => `${englishOrdinal(Number(n))} Season`)
    .replace(/\b(primera|segunda|tercera|cuarta)\s+temp(?:orada)?\b/gi, (_, w: string) => {
      const n = Number(ORDINALS_ES[w.toLowerCase()]);
      return `${englishOrdinal(n)} Season`;
    })
    .replace(/\bparte\s+(\d+)\b/gi, "Part $1")
    .replace(/\s+/g, " ")
    .trim();
}

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function parseUrl(url: string): { title: string; progress: number | null } | null {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (u.hostname.includes("animeflv")) {
      if (parts[0] === "ver" && parts[1]) {
        // animeflv episode URLs are /ver/<anime-slug>-<episode>
        const m = parts[1].match(/^(.*)-(\d+)$/);
        if (m) return { title: titleFromSlug(m[1]), progress: Number(m[2]) };
        return { title: titleFromSlug(parts[1]), progress: null };
      }
      if (parts[0] === "anime" && parts[1]) return { title: titleFromSlug(parts[1]), progress: null };
    }
    const last = parts[parts.length - 1];
    if (last) return { title: titleFromSlug(last.replace(/\.\w+$/, "")), progress: null };
  } catch {
    /* not a URL */
  }
  return null;
}

export function parseLine(rawLine: string, list: "watched" | "pending"): ParsedLine | null {
  const rawInput = rawLine.replace(/\s+/g, " ").trim();
  if (!rawInput) return null;

  let text = rawInput;
  const notes: string[] = [];
  let progress: number | null = null;
  let formatHint: MediaFormat | null = null;
  let yearHint: number | null = null;
  let legacyRating: number | null = null;
  let legacyVotes: number | null = null;
  const favorite = /de mis favoritos/i.test(text);

  // Whole-line URL
  if (/^https?:\/\//i.test(text)) {
    const parsed = parseUrl(text);
    if (!parsed) return null;
    text = parsed.title;
    progress = parsed.progress;
  }
  // Inline URLs (e.g. "Dance Dance Danseur https://...")
  text = text.replace(/https?:\/\/\S+/gi, " ").trim();

  // "==== Serie Original de 25 cap" style trailers
  const eq = text.split(/={2,}/);
  if (eq.length > 1) {
    text = eq[0];
    const rest = eq.slice(1).join(" ").trim();
    if (rest) notes.push(rest);
  }

  // {2015} {PELICULA}
  text = text.replace(/\{([^}]*)\}/g, (_, inner: string) => {
    const y = inner.match(/^(19|20)\d{2}$/);
    if (y) yearHint = Number(inner);
    else formatHint = formatHint ?? formatFromText(inner);
    return " ";
  });

  // Parentheticals: year, rating, format hints or notes
  text = text.replace(/\(([^)]*)\)/g, (_, innerRaw: string) => {
    const inner = innerRaw.trim();
    if (/^(19|20)\d{2}$/.test(inner)) {
      yearHint = Number(inner);
      return " ";
    }
    const r = inner.match(/^([1-5])\.(\d)?\s*[-–]?\s*(\d{2,6})?$/);
    if (r) {
      legacyRating = Number(`${r[1]}.${r[2] ?? "0"}`);
      legacyVotes = r[3] ? Number(r[3]) : null;
      return " ";
    }
    const f = formatFromText(inner);
    if (f && inner.split(/\s+/).length <= 2) {
      formatHint = formatHint ?? f;
      return " ";
    }
    if (inner) notes.push(inner);
    return " ";
  });
  // Unbalanced parens
  text = text.replace(/[()]/g, " ");

  // Trailing rating "4.7 - 2454", "4.6-501", "4. - 1197"
  text = text.replace(/\*+/g, " ").replace(/\s+/g, " ").trim();
  const rm = text.match(RATING_RE);
  if (rm && rm.index !== undefined) {
    legacyRating = Number(`${rm[1]}.${rm[2] ?? "0"}`);
    legacyVotes = rm[3] ? Number(rm[3]) : null;
    text = text.slice(0, rm.index).trim();
  }

  // Progress: "cap 4 quede"
  const cap = text.match(/\bcap(?:itulo)?\.?\s*(\d+)\b.*$/i);
  if (cap && cap.index !== undefined) {
    progress = Number(cap[1]);
    notes.push(text.slice(cap.index).trim());
    text = text.slice(0, cap.index).trim();
  }

  // "X + Specials", "X + 3 Ovas", "X y Specials", "X + Other thing"
  const plusParts = text.split(/\s\+\s/);
  if (plusParts.length > 1) {
    text = plusParts[0].trim();
    notes.push(`Incluye: ${plusParts.slice(1).join(" + ").trim()}`);
  }
  const ySpecials = text.match(/\sy\s+((?:\d+\s*)?(?:ovas?|specials?|especiales))\s*$/i);
  if (ySpecials && ySpecials.index !== undefined) {
    notes.push(`Incluye: ${ySpecials[1]}`);
    text = text.slice(0, ySpecials.index).trim();
  }
  // Inline Spanish commentary without separator
  const commentary = text.match(/\s(Historia alternativa|Recomendable|Cuenta la historia)\b.*$/i);
  if (commentary && commentary.index !== undefined) {
    notes.push(commentary[0].trim());
    text = text.slice(0, commentary.index).trim();
  }
  text = text.replace(/''|"/g, " ").replace(/\s+[-–]+\s*$/, "").trim();
  text = text.replace(/\s+-\s+\d+\s+caps?\b.*$/i, (m) => {
    notes.push(m.replace(/^\s*-\s*/, ""));
    return "";
  });
  text = text.replace(/\bEmisi[oó]n\b/gi, " ");
  text = text.replace(/[,;]\s*$/, "").replace(/\s+/g, " ").trim();

  // Alternatives: " / " or " - " separated
  const alternatives: string[] = [];
  let primary = text;
  if (/\s\/\s?|\s?\/\s/.test(text)) {
    const parts = text.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean);
    primary = parts[0];
    alternatives.push(...parts.slice(1));
  }
  const dashParts = primary.split(/\s+[-–]\s+/).map((p) => p.trim()).filter(Boolean);
  if (dashParts.length > 1) {
    const kept: string[] = [];
    for (const [i, p] of dashParts.entries()) {
      if (i > 0 && NOTE_HINTS.test(p)) notes.push(p);
      else if (i > 0 && /^(anime|pel[ií]cula|especial|movie|ova|ona)$/i.test(p)) {
        formatHint = formatHint ?? formatFromText(p);
        continue;
      }
      else kept.push(p);
    }
    primary = kept.join(" ");
    if (kept.length > 1) alternatives.unshift(...kept);
  }

  const seasonNormalized = normalizeSeasonWords(primary);
  const queries = Array.from(
    new Set(
      [seasonNormalized, ...alternatives.map(normalizeSeasonWords)]
        .map((q) => q.replace(/\s+/g, " ").trim())
        .filter((q) => q.length >= 2),
    ),
  );
  if (queries.length === 0) return null;

  // A format word inside the title itself wins over a generic "(TV)".
  const inlineFormat = formatFromText(primary.match(/\b(movie|pel[ií]cula|ovas?|onas?|specials?)\b/i)?.[0] ?? "");
  if (inlineFormat) formatHint = inlineFormat;

  return {
    rawInput,
    label: primary || queries[0],
    queries,
    formatHint,
    yearHint,
    legacyRating,
    legacyVotes,
    notes: notes.length ? notes.join(" · ") : null,
    progress,
    favorite,
    status: list === "watched" ? "watched" : progress ? "watching" : "pending",
  };
}
