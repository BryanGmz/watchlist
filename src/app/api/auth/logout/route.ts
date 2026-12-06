import { SESSION_COOKIE } from "@/server/auth/auth.service";
import { route } from "../../_lib/http";

export const POST = route(async () => {
  const res = Response.json({ isAdmin: false });
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
});
