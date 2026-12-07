import { getContainer } from "@/server/container";
import { currentUser, ok, route } from "../../_lib/http";

type Ctx = { params: Promise<{ username: string }> };

/** Public info of a profile (404 if it doesn't exist or is private). */
export const GET = route<Ctx>(async (_req, { params }) => {
  const { username } = await params;
  const view = await getContainer().profiles.view(username.toLowerCase(), await currentUser());
  return ok({ profile: view.owner, isOwner: view.isOwner });
});
