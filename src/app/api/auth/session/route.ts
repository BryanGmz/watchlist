import { getContainer } from "@/server/container";
import { isAdmin, ok, route } from "../../_lib/http";

export const GET = route(async (req) =>
  ok({ isAdmin: await isAdmin(req), authConfigured: getContainer().auth.configured }),
);
