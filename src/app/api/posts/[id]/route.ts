import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await currentUser();
  const posts = await listPosts({ viewerId: user?.id ?? null, postId: id, includeHidden: true });
  const post = posts[0];
  if (!post) return bad("Post not found.", 404);
  const owner = user && (user.id === post.author.id || user.isAdmin);
  if (post.status === "removed" && !user?.isAdmin) return bad("Post not found.", 404);
  if (post.status !== "published" && !owner) return bad("Post not found.", 404);
  if (user && !owner) {
    const blocked = await sql("select 1 from blocks where blocker_id = $1 and blocked_id = $2", [user.id, post.author.id]);
    if (blocked.length) return bad("Post not found.", 404);
  }
  const hidden = user
    ? (await sql("select 1 from hidden_posts where user_id = $1 and post_id = $2", [user.id, id])).length > 0
    : false;
  const comments = await sql<{
    id: string;
    body: string;
    gif_url: string | null;
    gif_preview: string | null;
    created_at: string;
    username: string;
    display_name: string;
    is_sample: boolean;
  }>(
    `select c.id, c.body, c.gif_url, c.gif_preview, c.created_at, u.username, u.display_name, u.is_sample
     from comments c join users u on u.id = c.author_id
     where c.post_id = $1 order by c.created_at`,
    [id],
  );
  return json({
    post,
    hidden,
    viewer: user ? { id: user.id, username: user.username, isAdmin: user.isAdmin } : null,
    comments: comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      gifUrl: comment.gif_url,
      gifPreview: comment.gif_preview,
      createdAt: comment.created_at,
      username: comment.username,
      displayName: comment.display_name,
      isSample: comment.is_sample,
    })),
  });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to remove a post.", 401);
  const { id } = await context.params;
  const rows = await sql<{ author_id: string }>("select author_id from posts where id = $1", [id]);
  if (!rows[0]) return bad("Post not found.", 404);
  if (rows[0].author_id !== user.id && !user.isAdmin) return bad("You can only remove your own post.", 403);
  await sql("update posts set status = 'removed', block_message = null where id = $1", [id]);
  return json({ ok: true });
}
