import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/http";
import { getProfile } from "@/lib/store";

export async function GET(_request: Request, context: { params: Promise<{ username: string }> }) {
  const { username } = await context.params;
  const user = await currentUser();
  const profile = await getProfile(username.toLowerCase(), user?.id ?? null, {
    countVisit: true,
    viewerIsAdmin: user?.isAdmin,
  });
  if (!profile) return bad("Profile not found.", 404);
  return json({ profile });
}
