import { getContainer } from "@/server/container";
import { importRunSchema } from "@/shared/schemas";
import { ok, parseBody, requireUser, route } from "../../_lib/http";

export const maxDuration = 60;

/** Processes the next batch of the user's unidentified titles. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const { batchSize } = await parseBody(req, importRunSchema);
  return ok(await getContainer().imports.runBatch(user.id, batchSize));
});
