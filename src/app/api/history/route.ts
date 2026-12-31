import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ items: [] });
  const rows = await sql<{
    post_id: string;
    progress_sec: number;
    duration_sec: number;
    watched_at: string;
    title: string;
    body: string;
    thumbnail_media_id: string | null;
    username: string;
    display_name: string;
  }>(
    `select wh.post_id, wh.progress_sec, coalesce(wh.duration_sec, p.duration_sec, 0) as duration_sec, wh.watched_at,
            coalesce(p.title, '') as title, p.body, p.thumbnail_media_id, u.username, u.display_name
     from watch_history wh
     join posts p on p.id = wh.post_id
     join users u on u.id = p.author_id
     where wh.user_id = $1 and p.status = 'published' and u.is_banned = false
     order by wh.watched_at desc
     limit 16`,
    [user.id],
  );
  return json({
    items: rows.map((r) => ({
      postId: r.post_id,
      progressSec: Number(r.progress_sec ?? 0),
      durationSec: Number(r.duration_sec ?? 0),
      watchedAt: r.watched_at,
      title: r.title || r.body.slice(0, 60) || "Video",
      thumbnailId: r.thumbnail_media_id,
      username: r.username,
      displayName: r.display_name,
    })),
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return json({ ok: true });
  const body = (await request.json().catch(() => null)) as {
    postId?: string;
    progressSec?: number;
    durationSec?: number;
  } | null;
  const postId = body?.postId?.trim() ?? "";
  if (!postId) return bad("Missing postId.");
  const progressSec = Math.max(0, Math.floor(Number(body?.progressSec ?? 0) || 0));
  const durationSec = Math.max(0, Math.floor(Number(body?.durationSec ?? 0) || 0));
  await sql(
    `insert into watch_history (user_id, post_id, progress_sec, duration_sec, watched_at)
     values ($1, $2, $3, $4, now())
     on conflict (user_id, post_id) do update
       set progress_sec = $3, duration_sec = greatest(watch_history.duration_sec, $4), watched_at = now()`,
    [user.id, postId, progressSec, durationSec],
  ).catch(() => undefined);
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  await sql("delete from watch_history where user_id = $1", [user.id]);
  return json({ ok: true });
}
