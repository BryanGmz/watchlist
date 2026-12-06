import { getContainer } from "@/server/container";
import { sourceRefSchema } from "@/shared/schemas";
import { ok, parseBody, requireAdmin, route } from "../../../_lib/http";

type Ctx = { params: Promise<{ id: string }> };

/** Candidates for fixing a match. `?q=` searches the catalogs again. */
export const GET = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req);
  const { id } = await params;
  const q = req.nextUrl.searchParams.get("q")?.trim() || undefined;
  return ok(await getContainer().titles.candidatesFor(id, q));
});

export const POST = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req);
  const { id } = await params;
  const ref = await parseBody(req, sourceRefSchema);
  return ok(await getContainer().titles.setMatch(id, ref));
});
