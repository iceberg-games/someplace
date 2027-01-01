import { currentUser } from "@/lib/auth";
import { bad, json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in to see your saved posts.", 401);
  const posts = await listPosts({ viewerId: user.id, savedFor: user.id, limit: 80 });
  return json({ posts });
}
