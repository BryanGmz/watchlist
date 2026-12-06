import "server-only";
import { z } from "zod";
import { ConfigError } from "../lib/errors";

const schema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10).optional(),
  TMDB_API_KEY: z.string().min(10).optional(),
  ADMIN_PASSWORD: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16).optional(),
  /** "supabase" | "memory". Defaults to supabase when credentials exist. */
  DATA_DRIVER: z.enum(["supabase", "memory"]).optional(),
  /** "live" | "mock". Mock is for local development without network. */
  METADATA_DRIVER: z.enum(["live", "mock"]).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const e = process.env;
  // Accept Supabase's newer variable names too (URL from the public var, sb_secret_ key).
  const parsed = schema.safeParse({
    ...e,
    SUPABASE_URL: e.SUPABASE_URL || e.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: e.SUPABASE_SERVICE_ROLE_KEY || e.SUPABASE_SECRET_KEY,
  });
  if (!parsed.success) {
    throw new ConfigError(`Variables de entorno inválidas: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  cached = parsed.data;
  return cached;
}

export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const value = env()[key];
  if (value === undefined || value === null || value === "") {
    throw new ConfigError(`Falta la variable de entorno ${String(key)}`);
  }
  return value as NonNullable<Env[K]>;
}
