import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { LIMITS } from "@/lib/limits";
import { textViolation } from "@/lib/moderation";
import { notifyUser } from "@/lib/streaks";
import { notifyMentions } from "@/lib/mentions";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to comment.", 401);
  const { id } = await context.params;
  const post = await sql<{ status: string; author_id: string; title: string }>(
    "select status, author_id, title from posts where id = $1",
    [id],
  );
  if (post[0]?.status !== "published") return bad("Post not found.", 404);
  const body = (await request.json().catch(() => null)) as {
    body?: string;
    gifUrl?: string;
    gifPreview?: string;
    parentId?: string | null;
  } | null;
  const text = (body?.body ?? "").trim().slice(0, LIMITS.comment);
  const gifUrl = body?.gifUrl ?? "";
  const gifPreview = body?.gifPreview ?? "";
  const parentId = body?.parentId?.trim() || null;
  if (!text && !gifUrl) return bad("Write a comment or add a GIF.");
  if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not allowed.");
  if (textViolation(text)) return bad("This comment was blocked because it doesn't follow our community standards. Your account has not been penalized.");

  let parentAuthorId: string | null = null;
  if (parentId) {
    const parent = await sql<{ id: string; author_id: string }>(
      "select id, author_id from comments where id = $1 and post_id = $2",
      [parentId, id],
    );
    if (!parent[0]) return bad("Parent comment not found.", 404);
    parentAuthorId = parent[0].author_id;
  }

  const commentId = crypto.randomUUID();
  await sql(
    "insert into comments (id, post_id, author_id, parent_id, body, gif_url, gif_preview) values ($1,$2,$3,$4,$5,$6,$7)",
    [commentId, id, user.id, parentId, text, gifUrl || null, gifPreview || null],
  );

  if (parentAuthorId) {
    await notifyUser({
      userId: parentAuthorId,
      actorId: user.id,
      kind: "reply",
      postId: id,
      message: `@${user.username} replied to your comment`,
    });
  } else {
    await notifyUser({
      userId: post[0].author_id,
      actorId: user.id,
      kind: "comment",
      postId: id,
      message: `@${user.username} commented on ${post[0].title ? `"${post[0].title.slice(0, 40)}"` : "your post"}`,
    });
  }

  await notifyMentions({
    text,
    actorId: user.id,
    actorUsername: user.username,
    postId: id,
    where: "comment",
    skipUserIds: [parentAuthorId ?? post[0].author_id],
  });

  return json({ ok: true, id: commentId });
}
