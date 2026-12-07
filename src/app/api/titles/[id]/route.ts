import { getContainer } from "@/server/container";
import { NotFoundError } from "@/server/lib/errors";
import { updateTitleSchema } from "@/shared/schemas";
import { currentUser, ok, parseBody, requireUser, route } from "../../_lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  const c = getContainer();
  const title = await c.titles.get(id);
  const viewer = await currentUser();
  if (!(await c.profiles.canRead(title.userId, viewer))) throw new NotFoundError("Ese título no existe");
  return ok({ ...(await c.titles.detail(title)), isOwner: viewer?.id === title.userId });
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const input = await parseBody(req, updateTitleSchema);
  return ok(await getContainer().titles.update(user.id, id, input));
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await getContainer().titles.remove(user.id, id);
  return new Response(null, { status: 204 });
});
