import { getContainer } from "@/server/container";
import { signInSchema } from "@/shared/schemas";
import { ok, parseBody, route } from "../../_lib/http";

export const POST = route(async (req) => {
  const { email, password } = await parseBody(req, signInSchema);
  const c = getContainer();
  const user = await (await c.auth()).signIn(email, password);
  const profile = await c.profiles.ensure(user);
  return ok({ user, profile });
});
