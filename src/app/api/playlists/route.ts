import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { ensureWatchLater } from "@/lib/store";

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  const username = url.searchParams.get("username")?.trim().toLowerCase();

  let targetId = user?.id ?? null;
  if (username) {
    const u = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [username]);
    targetId = u[0]?.id ?? null;
  }
  if (!targetId) return json({ playlists: [] });

  const isOwner = Boolean(user && user.id === targetId);
  if (isOwner) await ensureWatchLater(targetId);

  const rows = await sql<{
    id: string;
    title: string;
    description: string;
    is_watch_later: boolean;
    is_public: boolean;
    created_at: string;
    item_count: string;
    cover_media_id: string | null;
  }>(
    `select pl.id, pl.title, pl.description, pl.is_watch_later, pl.is_public, pl.created_at,
            (select count(*)::text from playlist_items pi where pi.playlist_id = pl.id) as item_count,
            (select coalesce(p.thumbnail_media_id, (select pm.media_id from post_media pm where pm.post_id = p.id order by pm.position limit 1))
             from playlist_items pi join posts p on p.id = pi.post_id
             where pi.playlist_id = pl.id order by pi.position, pi.added_at desc limit 1) as cover_media_id
     from playlists pl
     where pl.owner_id = $1 and (pl.is_public = true or $2::boolean)
     order by pl.is_watch_later desc, pl.created_at desc
     limit 40`,
    [targetId, isOwner],
  );

  return json({
    playlists: rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      isWatchLater: r.is_watch_later,
      isPublic: r.is_public,
      itemCount: Number(r.item_count ?? 0),
      coverMediaId: r.cover_media_id,
      createdAt: r.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to manage playlists.", 401);
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    title?: string;
    description?: string;
    isPublic?: boolean;
    postId?: string;
    playlistId?: string;
  } | null;

  if (body?.action === "watch-later" && body.postId) {
    const wlId = await ensureWatchLater(user.id);
    const exists = await sql("select 1 from playlist_items where playlist_id = $1 and post_id = $2", [wlId, body.postId]);
    if (exists.length) {
      await sql("delete from playlist_items where playlist_id = $1 and post_id = $2", [wlId, body.postId]);
      return json({ ok: true, saved: false, playlistId: wlId });
    }
    await sql(
      "insert into playlist_items (playlist_id, post_id, position) values ($1, $2, 0) on conflict do nothing",
      [wlId, body.postId],
    );
    return json({ ok: true, saved: true, playlistId: wlId });
  }

  if (body?.action === "delete" && body.playlistId) {
    await sql("delete from playlists where id = $1 and owner_id = $2 and is_watch_later = false", [body.playlistId, user.id]);
    return json({ ok: true });
  }

  const title = (body?.title ?? "").trim().slice(0, 60);
  if (!title) return bad("Give your playlist a title.");
  const description = (body?.description ?? "").trim().slice(0, 200);
  const isPublic = body?.isPublic !== false;
  const id = crypto.randomUUID();
  await sql(
    "insert into playlists (id, owner_id, title, description, is_watch_later, is_public) values ($1,$2,$3,$4,false,$5)",
    [id, user.id, title, description, isPublic],
  );
  if (body?.postId) {
    await sql("insert into playlist_items (playlist_id, post_id, position) values ($1,$2,0) on conflict do nothing", [id, body.postId]);
  }
  return json({ ok: true, id });
}
