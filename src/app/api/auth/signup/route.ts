import { getContainer } from "@/server/container";
import { ConflictError } from "@/server/lib/errors";
import { signUpSchema } from "@/shared/schemas";
import { originOf, ok, parseBody, route } from "../../_lib/http";

export const POST = route(async (req) => {
  const { email, password, username } = await parseBody(req, signUpSchema);
  const c = getContainer();
  // Check the username first so we don't create an account we can't name.
  if (await c.profiles.usernameTaken(username)) throw new ConflictError("Ese nombre de usuario ya está en uso");
  const auth = await c.auth();
  const res = await auth.signUp(email, password, `${originOf(req)}/auth/callback`);
  if (res.userId) await c.profiles.ensure({ id: res.userId, email }, username);
  return ok({ needsConfirmation: res.needsConfirmation });
});
