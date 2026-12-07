import { getContainer } from "@/server/container";
import { ok, requireUser, route } from "../../_lib/http";

export const maxDuration = 30;

export const GET = route(async () => {
  const user = await requireUser();
  return ok(await getContainer().imports.verify(user.id));
});
