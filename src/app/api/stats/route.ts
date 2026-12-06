import { connection } from "next/server";
import { getContainer } from "@/server/container";
import { ok, route } from "../_lib/http";

export const GET = route(async () => {
  await connection(); // always fresh: never prerender stats at build time
  return ok(await getContainer().imports.status());
});
