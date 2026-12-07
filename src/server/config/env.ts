import "server-only";
import { z } from "zod";
import { ConfigError } from "../lib/errors";

const schema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  /** Secret key (sb_secret_…) or legacy service_role key. Server only. */
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10).optional(),
  /** Publishable (sb_publishable_…) or legacy anon key. Used for Supabase Auth. */
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10).optional(),
  TMDB_API_KEY: z.string().min(10).optional(),
  /** Email allowed to bring the pre-multiuser library into their account. */
  LEGACY_OWNER_EMAIL: z.string().email().optional(),
  /** "true" to show "Continuar con Google" (enable the provider in Supabase first). */
  AUTH_GOOGLE: z.enum(["true", "false"]).optional(),
  /** Only for DATA_DRIVER=memory (local sessions). */
  SESSION_SECRET: z.string().min(16).optional(),
  DATA_DRIVER: z.enum(["supabase", "memory"]).optional(),
  METADATA_DRIVER: z.enum(["live", "mock"]).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

const first = (...values: (string | undefined)[]) => values.find((v) => v !== undefined && v !== "");

export function env(): Env {
  if (cached) return cached;
  const e = process.env;
  // Accept the names the Vercel ↔ Supabase integration creates, too.
  const parsed = schema.safeParse({
    ...e,
    SUPABASE_URL: first(e.SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_URL),
    SUPABASE_SERVICE_ROLE_KEY: first(e.SUPABASE_SERVICE_ROLE_KEY, e.SUPABASE_SECRET_KEY),
    SUPABASE_PUBLISHABLE_KEY: first(
      e.SUPABASE_PUBLISHABLE_KEY,
      e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      e.SUPABASE_ANON_KEY,
      e.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
    LEGACY_OWNER_EMAIL: first(e.LEGACY_OWNER_EMAIL),
  });
  if (!parsed.success) {
    throw new ConfigError(`Variables de entorno inválidas: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  cached = parsed.data;
  return cached;
}
