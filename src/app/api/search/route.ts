import { getContainer } from "@/server/container";
import { searchQuerySchema } from "@/shared/schemas";
import { ok, parseQuery, requireUser, route } from "../_lib/http";

export const GET = route(async (req) => {
  await requireUser();
  const { q, scope } = parseQuery(req, searchQuerySchema);
  return ok(await getContainer().metadata.search(q, scope));
});
