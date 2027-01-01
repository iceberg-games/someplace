import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { notifyMentions } from "@/lib/mentions";
import { notifySubscribersOfUpload, recordUploadStreak } from "@/lib/streaks";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const { id } = await context.params;
  const rows = await sql<{ author_id: string; status: string; title: string; body: string | null }>(
    "select author_id, status, title, body from posts where id = $1",
    [id],
  );
  if (!rows[0]) return bad("Post not found.", 404);
  if (rows[0].author_id !== user.id && !user.isAdmin) return bad("Not allowed.", 403);
  if (rows[0].status !== "draft" && rows[0].status !== "scheduled") return bad("Post is already published.");
  await sql("update posts set status = 'published', scheduled_for = null, created_at = now() where id = $1", [id]);
  await Promise.all([
    recordUploadStreak(user.id),
    notifySubscribersOfUpload(user.id, user.displayName || user.username, id, rows[0].title || ""),
    notifyMentions({ text: `${rows[0].title || ""} ${rows[0].body || ""}`, actorId: user.id, actorUsername: user.username, postId: id, where: "post" }),
  ]);
  return json({ ok: true });
}
