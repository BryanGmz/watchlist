import { getContainer } from "@/server/container";
import { ok, requireAdmin, route } from "../../_lib/http";

export const maxDuration = 60;

export const POST = route(async (req) => {
  await requireAdmin(req);
  return ok(await getContainer().imports.seed());
});
