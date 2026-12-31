import { currentUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  const tab = (url.searchParams.get("tab") ?? url.searchParams.get("mode") ?? "foryou").toLowerCase();
  const category = url.searchParams.get("category") ?? undefined;
  const tag = url.searchParams.get("tag")?.replace(/^#+/, "").toLowerCase() || undefined;

  if (tab === "shorts") {
    const posts = await listPosts({ viewerId: user?.id ?? null, shortsOnly: true, category, tag, limit: 30 });
    return json({ posts, tab });
  }
  if (tab === "subscriptions") {
    if (!user) return json({ posts: [], tab });
    const posts = await listPosts({ viewerId: user.id, subscriptionsFor: user.id, category, tag });
    return json({ posts, tab });
  }
  if (tab === "trending") {
    const posts = await listPosts({ viewerId: user?.id ?? null, trending: true, category, tag });
    return json({ posts, tab });
  }
  if (tab === "following" || tab === "home") {
    if (user) {
      const posts = await listPosts({ viewerId: user.id, feedFor: user.id, category, tag });
      if (tab === "following" || posts.length >= 3) return json({ posts, tab });
      const discover = await listPosts({ viewerId: user.id, discover: true, category, tag });
      const seen = new Set(posts.map((post) => post.id));
      return json({ posts: [...posts, ...discover.filter((post) => !seen.has(post.id))], tab });
    }
    const posts = await listPosts({ viewerId: null, discover: true, category, tag });
    return json({ posts, tab });
  }
  if (tab === "foryou") {
    if (user) {
      const posts = await listPosts({ viewerId: user.id, forYouFor: user.id, category, tag });
      return json({ posts, tab });
    }
    const posts = await listPosts({ viewerId: null, trending: true, category, tag });
    return json({ posts, tab });
  }

  const posts = await listPosts({ viewerId: user?.id ?? null, discover: true, category, tag });
  return json({ posts, tab: "discover" });
}
