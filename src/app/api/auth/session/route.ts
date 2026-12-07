import { connection } from "next/server";
import { getContainer } from "@/server/container";
import type { SessionInfo } from "@/shared/domain";
import { currentUser, ok, route } from "../../_lib/http";

export const GET = route(async () => {
  await connection();
  const c = getContainer();
  const user = await currentUser();
  const profile = user ? await c.profiles.ensure(user) : null;
  const info: SessionInfo = {
    user,
    profile,
    legacyAvailable: await c.legacy.available(user),
    googleEnabled: await c.googleEnabled(),
  };
  return ok(info);
});
