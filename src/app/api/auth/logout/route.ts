import { getContainer } from "@/server/container";
import { ok, route } from "../../_lib/http";

export const POST = route(async () => {
  await (await getContainer().auth()).signOut();
  return ok({ ok: true });
});
