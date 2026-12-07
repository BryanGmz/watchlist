import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { AppError, UnauthorizedError, ValidationError } from "../lib/errors";
import type { AuthGateway, AuthUser } from "./gateway";

/** Supabase errors → friendly Spanish messages. */
function translate(message: string): AppError {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return new UnauthorizedError("Correo o contraseña incorrectos");
  if (m.includes("email not confirmed")) return new UnauthorizedError("Confirma tu correo antes de entrar (revisa tu bandeja)");
  if (m.includes("already registered") || m.includes("already been registered")) return new ValidationError("Ese correo ya tiene cuenta. Entra con él.");
  if (m.includes("password")) return new ValidationError("La contraseña debe tener al menos 6 caracteres");
  if (m.includes("rate limit") || m.includes("too many")) return new AppError("Demasiados intentos, espera un momento", 429, "rate_limited");
  if (m.includes("provider is not enabled")) return new ValidationError("El inicio con Google no está activado en Supabase");
  return new AppError(message, 400, "auth_error");
}

let providersCache: { at: number; external: Record<string, boolean> } | null = null;

export class SupabaseAuthGateway implements AuthGateway {
  constructor(
    private readonly client: SupabaseClient,
    private readonly url: string,
    private readonly publishableKey: string,
  ) {}

  static async forRequest(url: string, publishableKey: string) {
    const store = await cookies();
    const client = createServerClient(url, publishableKey, {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) store.set(name, value, options);
          } catch {
            // Called from a context that can't set cookies; the next request refreshes.
          }
        },
      },
    });
    return new SupabaseAuthGateway(client, url, publishableKey);
  }

  async signUp(email: string, password: string, redirectTo: string) {
    const { data, error } = await this.client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
    if (error) throw translate(error.message);
    // Supabase hides existing accounts behind an empty identities list.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      throw new ValidationError("Ese correo ya tiene cuenta. Entra con él.");
    }
    return { userId: data.user?.id ?? null, needsConfirmation: !data.session };
  }

  async signIn(email: string, password: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw translate(error.message);
    return { id: data.user.id, email: data.user.email ?? null };
  }

  async signOut() {
    await this.client.auth.signOut();
  }

  async currentUser(): Promise<AuthUser | null> {
    const { data, error } = await this.client.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    const meta = (data.claims.user_metadata ?? {}) as Record<string, unknown>;
    return {
      id: String(data.claims.sub),
      email: (data.claims.email as string) ?? null,
      name: ((meta.full_name ?? meta.name) as string) ?? null,
      avatarUrl: ((meta.avatar_url ?? meta.picture) as string) ?? null,
    };
  }

  async oauthUrl(provider: "google", redirectTo: string) {
    const { data, error } = await this.client.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data.url) throw translate(error?.message ?? "No se pudo iniciar con Google");
    return data.url;
  }

  /** Reads the project's public auth settings (cached 5 min). */
  async providerEnabled(provider: "google") {
    if (!providersCache || Date.now() - providersCache.at > 5 * 60_000) {
      try {
        const res = await fetch(`${this.url}/auth/v1/settings`, { headers: { apikey: this.publishableKey }, cache: "no-store" });
        const json = (await res.json()) as { external?: Record<string, boolean> };
        providersCache = { at: Date.now(), external: json.external ?? {} };
      } catch {
        return false;
      }
    }
    return Boolean(providersCache.external[provider]);
  }

  async exchangeCode(code: string) {
    const { error } = await this.client.auth.exchangeCodeForSession(code);
    if (error) throw translate(error.message);
  }
}
