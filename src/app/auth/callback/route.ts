import { NextResponse, type NextRequest } from "next/server";
import { getContainer } from "@/server/container";

/** Landing point for Google sign-in and email confirmation links. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const origin = req.nextUrl.origin;
  if (code) {
    try {
      const c = getContainer();
      const auth = await c.auth();
      await auth.exchangeCode(code);
      const user = await auth.currentUser();
      if (user) await c.profiles.ensure(user);
    } catch {
      return NextResponse.redirect(`${origin}/entrar?error=auth`);
    }
  }
  return NextResponse.redirect(`${origin}/`);
}
