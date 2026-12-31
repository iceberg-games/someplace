import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { LIMITS } from "@/lib/limits";
import { textViolation } from "@/lib/moderation";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to comment.", 401);
  const { id } = await context.params;
  const post = await sql<{ status: string }>("select status from posts where id = $1", [id]);
  if (post[0]?.status !== "published") return bad("Post not found.", 404);
  const body = (await request.json().catch(() => null)) as { body?: string; gifUrl?: string; gifPreview?: string } | null;
  const text = (body?.body ?? "").trim().slice(0, LIMITS.comment);
  const gifUrl = body?.gifUrl ?? "";
  const gifPreview = body?.gifPreview ?? "";
  if (!text && !gifUrl) return bad("Write a comment or add a GIF.");
  if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not allowed.");
  if (textViolation(text)) return bad("Your video was terminated for violating our services.");
  const commentId = crypto.randomUUID();
  await sql(
    "insert into comments (id, post_id, author_id, body, gif_url, gif_preview) values ($1,$2,$3,$4,$5,$6)",
    [commentId, id, user.id, text, gifUrl || null, gifPreview || null],
  );
  return json({ ok: true, id: commentId });
}
