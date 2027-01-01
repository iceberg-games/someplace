import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

const LABELS: Record<string, string> = {
  first_post: "Your first post is live!",
  followers_10: "You reached 10 followers!",
  followers_100: "You reached 100 followers!",
  views_100: "Your posts hit 100 views!",
};

async function reached(userId: string): Promise<string[]> {
  const [posts, followers, views] = await Promise.all([
    sql<{ n: string }>("select count(*)::text as n from posts where author_id = $1 and status = 'published'", [userId]),
    sql<{ n: string }>("select count(*)::text as n from subscriptions where channel_id = $1", [userId]),
    sql<{ n: string }>("select coalesce(sum(view_count), 0)::text as n from posts where author_id = $1", [userId]),
  ]);
  const out: string[] = [];
  if (Number(posts[0]?.n ?? 0) >= 1) out.push("first_post");
  const f = Number(followers[0]?.n ?? 0);
  if (f >= 10) out.push("followers_10");
  if (f >= 100) out.push("followers_100");
  if (Number(views[0]?.n ?? 0) >= 100) out.push("views_100");
  return out;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const all = await reached(user.id);
  const seen = await sql<{ milestone: string }>("select milestone from milestone_seen where user_id = $1", [user.id]);
  const seenSet = new Set(seen.map((s) => s.milestone));
  const fresh = all.filter((m) => !seenSet.has(m));
  return json({ milestones: fresh.map((m) => ({ id: m, label: LABELS[m] })) });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const body = (await request.json().catch(() => null)) as { milestones?: string[] } | null;
  const ids = (body?.milestones ?? []).filter((m) => typeof m === "string" && m in LABELS).slice(0, 10);
  for (const m of ids) {
    await sql("insert into milestone_seen (user_id, milestone) values ($1, $2) on conflict do nothing", [user.id, m]);
  }
  return json({ ok: true });
}
