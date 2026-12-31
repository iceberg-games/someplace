import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/http";
import { isProfileLocked } from "@/lib/profile-lock";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  return json({ locked: await isProfileLocked(user.id) });
}
