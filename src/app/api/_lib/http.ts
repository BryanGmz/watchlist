import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z, type ZodType } from "zod";
import type { AuthUser } from "@/server/auth/gateway";
import { getContainer } from "@/server/container";
import { AppError, UnauthorizedError, ValidationError } from "@/server/lib/errors";

/**
 * Thin controller helpers: parsing, auth and error → HTTP mapping.
 * Business rules (ownership, visibility) live in src/server/services.
 */
type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      // Let Next.js internal control-flow errors (prerender bail-outs, etc.) through.
      unstable_rethrow(e);
      if (e instanceof AppError) {
        return Response.json({ error: { code: e.code, message: e.message, details: e.details ?? null } }, { status: e.status });
      }
      console.error("[api] unexpected error", e);
      return Response.json({ error: { code: "internal", message: "Error inesperado del servidor" } }, { status: 500 });
    }
  };
}

export async function currentUser(): Promise<AuthUser | null> {
  return (await getContainer().auth()).currentUser();
}

export async function requireUser(): Promise<AuthUser> {
  const user = await currentUser();
  if (!user) throw new UnauthorizedError("Inicia sesión para continuar");
  // Make sure a profile exists (first request after sign-up / Google).
  await getContainer().profiles.ensure(user);
  return user;
}

export function parseQuery<T extends ZodType>(req: NextRequest, schema: T): z.infer<T> {
  const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ValidationError("Parámetros inválidos", z.treeifyError(parsed.error));
  return parsed.data;
}

export async function parseBody<T extends ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  const json = await req.json().catch(() => {
    throw new ValidationError("El cuerpo debe ser JSON");
  });
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ValidationError(first?.message ?? "Datos inválidos", z.treeifyError(parsed.error));
  }
  return parsed.data;
}

/** Absolute URL of this deployment (for auth redirects). */
export function originOf(req: NextRequest) {
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  return `${proto}://${host}`;
}

export const ok = (data: unknown, init?: ResponseInit) => Response.json(data, init);
