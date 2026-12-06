import type { LibraryStats, Title } from "../../shared/domain";

export function emptyStats(): LibraryStats {
  return {
    byStatus: { pending: 0, watching: 0, watched: 0, dropped: 0 },
    byMatch: { unprocessed: 0, matched: 0, needs_review: 0, not_found: 0, manual: 0 },
    byKind: { anime: 0, movie: 0, series: 0, unknown: 0 },
    genres: [],
    watchedGenres: [],
    byYear: [],
    averageScoreWatched: null,
    averagePersonalRating: null,
    favorites: 0,
    total: 0,
    yearRange: { min: null, max: null },
  };
}

function countGenres(titles: Title[]) {
  const m = new Map<string, number>();
  for (const t of titles) for (const g of t.genres) m.set(g, (m.get(g) ?? 0) + 1);
  return [...m.entries()].map(([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count);
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** Same aggregation as the SQL `library_stats()` function, for the memory driver. */
export function computeStats(titles: Title[]): LibraryStats {
  const s = emptyStats();
  const watched = titles.filter((t) => t.status === "watched");
  for (const t of titles) {
    s.byStatus[t.status]++;
    s.byMatch[t.matchStatus]++;
    s.byKind[t.kind]++;
    if (t.favorite) s.favorites++;
  }
  s.total = titles.length;
  s.genres = countGenres(titles);
  s.watchedGenres = countGenres(watched);
  const years = new Map<number, number>();
  for (const t of watched) if (t.year) years.set(t.year, (years.get(t.year) ?? 0) + 1);
  s.byYear = [...years.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => a.year - b.year);
  s.averageScoreWatched = avg(watched.map((t) => t.score).filter((x): x is number => x !== null));
  s.averagePersonalRating = avg(titles.map((t) => t.personalRating).filter((x): x is number => x !== null));
  const ys = titles.map((t) => t.year).filter((y): y is number => y !== null);
  s.yearRange = { min: ys.length ? Math.min(...ys) : null, max: ys.length ? Math.max(...ys) : null };
  return s;
}
