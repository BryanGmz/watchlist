import { getContainer } from "@/server/container";
import { createTitleSchema, listQuerySchema } from "@/shared/schemas";
import { ok, parseBody, parseQuery, requireAdmin, route } from "../_lib/http";

export const GET = route(async (req) => {
  const filters = parseQuery(req, listQuerySchema);
  return ok(await getContainer().titles.list(filters));
});

export const POST = route(async (req) => {
  await requireAdmin(req);
  const input = await parseBody(req, createTitleSchema);
  return ok(await getContainer().titles.create(input), { status: 201 });
});
