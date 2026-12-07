import { getContainer } from "@/server/container";
import { sourceRefSchema } from "@/shared/schemas";
import { ok, parseBody, requireUser, route } from "../../../_lib/http";

type Ctx = { params: Promise<{ id: string }> };

/** Candidates for fixing a match. `?q=` searches the catalogs again. */
export const GET = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const q = req.nextUrl.searchParams.get("q")?.trim() || undefined;
  return ok(await getContainer().titles.candidatesFor(user.id, id, q));
});

export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const ref = await parseBody(req, sourceRefSchema);
  return ok(await getContainer().titles.setMatch(user.id, id, ref));
});
