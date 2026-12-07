import { z } from "zod";
import { getContainer } from "@/server/container";
import { ok, parseBody, requireAdmin, route } from "../../_lib/http";

export const maxDuration = 30;

const schema = z.object({ seedKeys: z.array(z.string().min(1).max(64)).min(1).max(2000) });

export const POST = route(async (req) => {
  await requireAdmin(req);
  const { seedKeys } = await parseBody(req, schema);
  return ok(await getContainer().imports.restore(seedKeys));
});
