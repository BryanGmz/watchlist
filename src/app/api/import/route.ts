import { getContainer } from "@/server/container";
import { importCreateSchema } from "@/shared/schemas";
import { ok, parseBody, requireUser, route } from "../_lib/http";

export const maxDuration = 60;

/** Your import history. */
export const GET = route(async () => {
  const user = await requireUser();
  return ok(await getContainer().imports.history(user.id));
});

/** Paste a list: `dryRun` previews how it will be read; otherwise it is queued. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const { text, list, label, dryRun } = await parseBody(req, importCreateSchema);
  const imports = getContainer().imports;
  if (dryRun) return ok(imports.preview(text, list));
  return ok(await imports.createFromText(user.id, text, list, label), { status: 201 });
});
