import { getContainer } from "@/server/container";
import { updateTitleSchema } from "@/shared/schemas";
import { ok, parseBody, requireAdmin, route } from "../../_lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  return ok(await getContainer().titles.detail(id));
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req);
  const { id } = await params;
  const input = await parseBody(req, updateTitleSchema);
  return ok(await getContainer().titles.update(id, input));
});

export const DELETE = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req);
  const { id } = await params;
  await getContainer().titles.remove(id);
  return new Response(null, { status: 204 });
});
