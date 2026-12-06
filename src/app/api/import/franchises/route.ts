import { getContainer } from "@/server/container";
import { ok, requireAdmin, route } from "../../_lib/http";

export const POST = route(async (req) => {
  await requireAdmin(req);
  return ok(await getContainer().franchises.recompute());
});
