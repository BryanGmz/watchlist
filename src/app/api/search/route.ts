import { getContainer } from "@/server/container";
import { searchQuerySchema } from "@/shared/schemas";
import { ok, parseQuery, requireAdmin, route } from "../_lib/http";

export const GET = route(async (req) => {
  await requireAdmin(req);
  const { q, scope } = parseQuery(req, searchQuerySchema);
  return ok(await getContainer().metadata.search(q, scope));
});
