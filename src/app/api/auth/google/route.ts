import { getContainer } from "@/server/container";
import { ValidationError } from "@/server/lib/errors";
import { originOf, ok, route } from "../../_lib/http";

/** Returns the Google consent URL; the browser navigates to it. */
export const POST = route(async (req) => {
  const c = getContainer();
  if (!(await c.googleEnabled())) throw new ValidationError("El inicio con Google no está activado");
  const url = await (await c.auth()).oauthUrl("google", `${originOf(req)}/auth/callback`);
  return ok({ url });
});
