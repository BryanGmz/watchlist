import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import { z, type ZodType } from "zod";
import { SESSION_COOKIE } from "@/server/auth/auth.service";
import { getContainer } from "@/server/container";
import { AppError, UnauthorizedError, ValidationError } from "@/server/lib/errors";

/**
 * Thin controller helpers: parsing, auth guard and error → HTTP mapping.
 * Business logic lives in src/server/services.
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

export async function isAdmin(req: NextRequest): Promise<boolean> {
  return getContainer().auth.isAdmin(req.cookies.get(SESSION_COOKIE)?.value);
}

export async function requireAdmin(req: NextRequest): Promise<void> {
  if (!(await isAdmin(req))) throw new UnauthorizedError();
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
  if (!parsed.success) throw new ValidationError("Datos inválidos", z.treeifyError(parsed.error));
  return parsed.data;
}

export const ok = (data: unknown, init?: ResponseInit) => Response.json(data, init);
