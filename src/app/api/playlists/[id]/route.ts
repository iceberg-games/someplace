import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await currentUser();
  const rows = await sql<{
    id: string;
    owner_id: string;
    title: string;
    description: string;
    is_watch_later: boolean;
    is_public: boolean;
    created_at: string;
    username: string;
    display_name: string;
  }>(
    `select pl.*, u.username, u.display_name
     from playlists pl join users u on u.id = pl.owner_id
     where pl.id = $1`,
    [id],
  );
  const pl = rows[0];
  if (!pl) return bad("Playlist not found.", 404);
  if (!pl.is_public && pl.owner_id !== user?.id) return bad("Playlist is private.", 403);

  const itemRows = await sql<{ post_id: string }>(
    "select post_id from playlist_items where playlist_id = $1 order by position asc, added_at desc limit 60",
    [id],
  );
  const posts = [];
  for (const row of itemRows) {
    const found = await listPosts({ viewerId: user?.id ?? null, postId: row.post_id });
    if (found[0] && found[0].status === "published") posts.push(found[0]);
  }
  return json({
    playlist: {
      id: pl.id,
      title: pl.title,
      description: pl.description,
      isWatchLater: pl.is_watch_later,
      isPublic: pl.is_public,
      ownerUsername: pl.username,
      ownerDisplayName: pl.display_name,
      isOwner: Boolean(user && user.id === pl.owner_id),
    },
    posts,
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const { id } = await context.params;
  const pl = await sql<{ owner_id: string }>("select owner_id from playlists where id = $1", [id]);
  if (!pl[0]) return bad("Playlist not found.", 404);
  if (pl[0].owner_id !== user.id) return bad("You can only edit your own playlists.", 403);

  const body = (await request.json().catch(() => null)) as { postId?: string; action?: "add" | "remove" } | null;
  const postId = body?.postId?.trim() ?? "";
  if (!postId) return bad("Missing post.");

  if (body?.action === "remove") {
    await sql("delete from playlist_items where playlist_id = $1 and post_id = $2", [id, postId]);
    return json({ ok: true, added: false });
  }
  await sql(
    "insert into playlist_items (playlist_id, post_id, position) values ($1,$2,0) on conflict do nothing",
    [id, postId],
  );
  return json({ ok: true, added: true });
}
