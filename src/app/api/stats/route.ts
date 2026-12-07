import { connection } from "next/server";
import { getContainer } from "@/server/container";
import { userQuerySchema } from "@/shared/schemas";
import { currentUser, ok, parseQuery, route } from "../_lib/http";

export const GET = route(async (req) => {
  await connection();
  const { user } = parseQuery(req, userQuerySchema);
  const c = getContainer();
  const view = await c.profiles.view(user, await currentUser());
  return ok(await c.imports.status(view.ownerId));
});
