import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { notifyUser } from "@/lib/streaks";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const { id } = await context.params;
  const rows = await sql<{ id: string; post_id: string; author_id: string; is_pinned: boolean; post_author_id: string }>(
    `select c.id, c.post_id, c.author_id, coalesce(c.is_pinned, false) as is_pinned, p.author_id as post_author_id
     from comments c join posts p on p.id = c.post_id
     where c.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return bad("Comment not found.", 404);
  if (row.post_author_id !== user.id && !user.isAdmin) return bad("Only the creator can pin comments.", 403);
  const next = !row.is_pinned;
  if (next) {
    await sql("update comments set is_pinned = false where post_id = $1", [row.post_id]);
    await sql("update comments set is_pinned = true where id = $1", [id]);
    await notifyUser({
      userId: row.author_id,
      actorId: user.id,
      kind: "pin",
      postId: row.post_id,
      message: `@${user.username} pinned your comment!`,
    });
  } else {
    await sql("update comments set is_pinned = false where id = $1", [id]);
  }
  return json({ ok: true, isPinned: next });
}
