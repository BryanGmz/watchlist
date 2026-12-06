import { getContainer } from "@/server/container";
import { importRunSchema } from "@/shared/schemas";
import { ok, parseBody, requireAdmin, route } from "../../_lib/http";

export const maxDuration = 60;

/** Processes the next batch of unmatched titles. The admin page calls this in a loop. */
export const POST = route(async (req) => {
  await requireAdmin(req);
  const { batchSize } = await parseBody(req, importRunSchema);
  return ok(await getContainer().imports.runBatch(batchSize));
});
