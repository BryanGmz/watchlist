import { z } from "zod";
import { getContainer } from "@/server/container";
import { ok, parseBody, requireUser, route } from "../../_lib/http";

const schema = z.object({ statuses: z.array(z.enum(["not_found", "needs_review", "matched"])).min(1) });

export const POST = route(async (req) => {
  const user = await requireUser();
  const { statuses } = await parseBody(req, schema);
  return ok({ requeued: await getContainer().imports.requeue(user.id, statuses) });
});
