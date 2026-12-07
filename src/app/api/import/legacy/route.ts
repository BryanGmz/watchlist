import { getContainer } from "@/server/container";
import { ok, requireUser, route } from "../../_lib/http";

export const maxDuration = 60;

/** Brings the pre-multiuser library into the owner's account (one time). */
export const POST = route(async () => {
  const user = await requireUser();
  return ok(await getContainer().legacy.claim(user));
});
