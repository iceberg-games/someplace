import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/http";
import { animatedProfilePerk } from "@/lib/perks";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  return json(await animatedProfilePerk(user.id));
}
