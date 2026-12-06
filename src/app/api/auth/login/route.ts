import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/server/auth/auth.service";
import { getContainer } from "@/server/container";
import { loginSchema } from "@/shared/schemas";
import { parseBody, route } from "../../_lib/http";

export const POST = route(async (req) => {
  const { password } = await parseBody(req, loginSchema);
  const token = await getContainer().auth.login(password);
  const res = Response.json({ isAdmin: true });
  const secure = req.nextUrl.protocol === "https:" ? "; Secure" : "";
  res.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`,
  );
  return res;
});
