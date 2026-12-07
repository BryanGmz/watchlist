import { getContainer } from "@/server/container";
import { profileUpdateSchema } from "@/shared/schemas";
import { ok, parseBody, requireUser, route } from "../_lib/http";

export const GET = route(async () => {
  const user = await requireUser();
  return ok(await getContainer().profiles.ensure(user));
});

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const patch = await parseBody(req, profileUpdateSchema);
  return ok(await getContainer().profiles.update(user.id, patch));
});
