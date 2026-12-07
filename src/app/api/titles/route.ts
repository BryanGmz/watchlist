import { getContainer } from "@/server/container";
import { createTitleSchema, listQuerySchema } from "@/shared/schemas";
import { currentUser, ok, parseBody, parseQuery, requireUser, route } from "../_lib/http";

/** GET ?user=<username> lists a public profile; without it, your own list. */
export const GET = route(async (req) => {
  const { user, ...filters } = parseQuery(req, listQuerySchema);
  const c = getContainer();
  const view = await c.profiles.view(user, await currentUser());
  return ok(await c.titles.list(view.ownerId, filters));
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createTitleSchema);
  const { title } = await getContainer().titles.create(user.id, input);
  return ok(title, { status: 201 });
});
