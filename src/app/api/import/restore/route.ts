import { z } from "zod";
import { getContainer } from "@/server/container";
import { ok, parseBody, requireUser, route } from "../../_lib/http";

export const maxDuration = 30;

const schema = z.object({ importKeys: z.array(z.string().min(1).max(64)).min(1).max(5000) });

export const POST = route(async (req) => {
  const user = await requireUser();
  const { importKeys } = await parseBody(req, schema);
  return ok(await getContainer().imports.restore(user.id, importKeys));
});
