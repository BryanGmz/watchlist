import type { MediaFormat, MediaKind, SortOption, TitleStatus } from "./domain";

export const STATUS_LABELS: Record<TitleStatus, string> = {
  pending: "Pendientes",
  watching: "Viendo",
  watched: "Vistas",
  dropped: "Abandonadas",
};

export const STATUS_SINGULAR: Record<TitleStatus, string> = {
  pending: "Pendiente",
  watching: "Viendo",
  watched: "Vista",
  dropped: "Abandonada",
};

export const KIND_LABELS: Record<MediaKind, string> = {
  anime: "Anime",
  movie: "Película",
  series: "Serie",
  unknown: "Sin clasificar",
};

export const FORMAT_LABELS: Record<MediaFormat, string> = {
  TV: "Serie TV",
  TV_SHORT: "Cortos",
  MOVIE: "Película",
  OVA: "OVA",
  ONA: "ONA",
  SPECIAL: "Especial",
  MUSIC: "Musical",
};

export const SORT_LABELS: Record<SortOption, string> = {
  score: "Mejor valoradas",
  popularity: "Más populares",
  year_desc: "Más recientes",
  year_asc: "Más antiguas",
  title: "Título A–Z",
  recent: "Agregadas recientemente",
  rating: "Mi calificación",
};
