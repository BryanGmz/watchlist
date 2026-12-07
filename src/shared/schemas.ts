/**
 * API contracts (request validation). Shared by route handlers and the client.
 */
import { z } from "zod";
import { MEDIA_FORMATS, MEDIA_KINDS, SORT_OPTIONS, TITLE_STATUSES } from "./domain";

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined));

const boolParam = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === "true" || v === "1"));

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, "El usuario debe tener 3–30 caracteres: letras minúsculas, números o _");

export const listQuerySchema = z.object({
  /** Whose list: a public username. Empty = the signed-in user. */
  user: username.optional(),
  status: z.enum(TITLE_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  genres: csv,
  kind: z.enum(MEDIA_KINDS).optional(),
  format: z.enum(MEDIA_FORMATS).optional(),
  yearFrom: z.coerce.number().int().min(1900).max(2100).optional(),
  yearTo: z.coerce.number().int().min(1900).max(2100).optional(),
  favorite: boolParam,
  needsReview: boolParam,
  sort: z.enum(SORT_OPTIONS).default("score"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(48),
});

export const sourceRefSchema = z.object({
  source: z.enum(["anilist", "tmdb"]),
  externalId: z.string().min(1),
  tmdbMediaType: z.enum(["movie", "tv"]).nullish(),
});

export const createTitleSchema = z.union([
  sourceRefSchema.extend({
    status: z.enum(TITLE_STATUSES).default("pending"),
    notes: z.string().max(2000).nullish(),
  }),
  z.object({
    query: z.string().trim().min(2).max(200),
    status: z.enum(TITLE_STATUSES).default("pending"),
    notes: z.string().max(2000).nullish(),
  }),
]);

export const updateTitleSchema = z
  .object({
    status: z.enum(TITLE_STATUSES),
    personalRating: z.number().int().min(1).max(10).nullable(),
    favorite: z.boolean(),
    notes: z.string().max(2000).nullable(),
    progress: z.number().int().min(0).max(5000).nullable(),
    titleDisplay: z.string().trim().min(1).max(300),
    titleSecondary: z.string().trim().max(300).nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Nada que actualizar");

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
  scope: z.enum(["all", "anime", "other"]).default("all"),
});

export const signInSchema = z.object({
  email: z.string().trim().email("Correo inválido"),
  password: z.string().min(1, "Escribe tu contraseña").max(200),
});

export const signUpSchema = z.object({
  email: z.string().trim().email("Correo inválido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres").max(200),
  username,
});

export const profileUpdateSchema = z
  .object({
    username,
    displayName: z.string().trim().max(60).nullable(),
    isPublic: z.boolean(),
  })
  .partial();

export const userQuerySchema = z.object({ user: username.optional() });

export const importCreateSchema = z.object({
  text: z.string().min(1, "Pega al menos un título").max(500_000),
  list: z.enum(["watched", "pending", "watching"]),
  label: z.string().trim().max(80).optional(),
  dryRun: z.boolean().optional(),
});

export const importRunSchema = z.object({
  batchSize: z.number().int().min(1).max(10).default(4),
  retryNotFound: z.boolean().default(false),
});

export type ListQuery = z.infer<typeof listQuerySchema>;
export type CreateTitleInput = z.infer<typeof createTitleSchema>;
export type UpdateTitleInput = z.infer<typeof updateTitleSchema>;
export type SourceRef = z.infer<typeof sourceRefSchema>;
