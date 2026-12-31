import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, clientKey, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const { id } = await context.params;
  const post = await sql<{ id: string; view_count: number; duration_sec: number | null }>(
    "select id, coalesce(view_count, 0) as view_count, duration_sec from posts where id = $1 and status = 'published'",
    [id],
  );
  if (!post[0]) return bad("Post not found.", 404);
  const user = await currentUser();
  const viewerKey = user ? `u:${user.id}` : clientKey(request, "view");
  const recent = await sql(
    "select 1 from post_views where post_id = $1 and viewer_key = $2 and created_at > now() - interval '10 minutes' limit 1",
    [id, viewerKey],
  );
  let viewCount = Number(post[0].view_count ?? 0);
  if (!recent.length) {
    await sql("insert into post_views (id, post_id, viewer_id, viewer_key) values ($1,$2,$3,$4)", [
      crypto.randomUUID(),
      id,
      user?.id ?? null,
      viewerKey,
    ]);
    const updated = await sql<{ view_count: number }>(
      "update posts set view_count = coalesce(view_count, 0) + 1 where id = $1 returning view_count",
      [id],
    );
    viewCount = Number(updated[0]?.view_count ?? viewCount + 1);
  }
  if (user) {
    await sql(
      `insert into watch_history (user_id, post_id, progress_sec, duration_sec, watched_at)
       values ($1, $2, 0, $3, now())
       on conflict (user_id, post_id) do update set watched_at = now()`,
      [user.id, id, post[0].duration_sec ?? 0],
    ).catch(() => undefined);
  }
  return json({ ok: true, viewCount });
}
