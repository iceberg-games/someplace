import { currentUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "discover" ? "discover" : "home";
  if (mode === "home" && user) {
    const posts = await listPosts({ viewerId: user.id, feedFor: user.id });
    if (posts.length >= 3) return json({ posts, mode });
    const discover = await listPosts({ viewerId: user.id, discover: true });
    const seen = new Set(posts.map((post) => post.id));
    return json({ posts: [...posts, ...discover.filter((post) => !seen.has(post.id))], mode });
  }
  const posts = await listPosts({ viewerId: user?.id ?? null, discover: true });
  return json({ posts, mode: "discover" });
}
