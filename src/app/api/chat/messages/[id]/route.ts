import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const { id } = await context.params;
  const rows = await sql<{ sender_id: string }>("select sender_id from direct_messages where id = $1", [id]);
  if (!rows[0]) return bad("Message not found.", 404);
  if (rows[0].sender_id !== user.id && !user.isAdmin) return bad("Not allowed.", 403);
  await sql("update direct_messages set removed_at = now(), removed_by = $2 where id = $1", [id, user.id]);
  return json({ ok: true });
}
