/** Unified Spanish genre vocabulary across providers. */

export const ANILIST_GENRES: Record<string, string> = {
  Action: "Acción",
  Adventure: "Aventura",
  Comedy: "Comedia",
  Drama: "Drama",
  Ecchi: "Ecchi",
  Fantasy: "Fantasía",
  Horror: "Terror",
  "Mahou Shoujo": "Mahou Shoujo",
  Mecha: "Mecha",
  Music: "Música",
  Mystery: "Misterio",
  Psychological: "Psicológico",
  Romance: "Romance",
  "Sci-Fi": "Ciencia ficción",
  "Slice of Life": "Recuentos de la vida",
  Sports: "Deportes",
  Supernatural: "Sobrenatural",
  Thriller: "Suspenso",
};

export const TMDB_GENRES: Record<number, string[]> = {
  28: ["Acción"],
  12: ["Aventura"],
  16: ["Animación"],
  35: ["Comedia"],
  80: ["Crimen"],
  99: ["Documental"],
  18: ["Drama"],
  10751: ["Familia"],
  14: ["Fantasía"],
  36: ["Historia"],
  27: ["Terror"],
  10402: ["Música"],
  9648: ["Misterio"],
  10749: ["Romance"],
  878: ["Ciencia ficción"],
  10770: ["Película de TV"],
  53: ["Suspenso"],
  10752: ["Bélica"],
  37: ["Western"],
  10759: ["Acción", "Aventura"],
  10762: ["Infantil"],
  10763: ["Noticias"],
  10764: ["Reality"],
  10765: ["Ciencia ficción", "Fantasía"],
  10766: ["Telenovela"],
  10767: ["Talk show"],
  10768: ["Bélica", "Política"],
};

export function mapAniListGenres(genres: string[] | null | undefined): string[] {
  return Array.from(new Set((genres ?? []).map((g) => ANILIST_GENRES[g] ?? g)));
}

export function mapTmdbGenres(ids: number[] | null | undefined): string[] {
  return Array.from(new Set((ids ?? []).flatMap((id) => TMDB_GENRES[id] ?? [])));
}
