import { currentUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { getProfile } from "@/lib/store";
import { gifProvider } from "@/lib/gifs";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ user: null, gifProvider: gifProvider() });
  const profile = await getProfile(user.username, user.id);
  return json({ user, profile, gifProvider: gifProvider() });
}
