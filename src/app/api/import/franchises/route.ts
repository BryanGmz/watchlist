import { getContainer } from "@/server/container";
import { ok, requireUser, route } from "../../_lib/http";

export const POST = route(async () => {
  await requireUser();
  return ok(await getContainer().franchises.recompute());
});
