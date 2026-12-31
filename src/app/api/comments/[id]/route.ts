import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const { id } = await context.params;
  const rows = await sql<{ author_id: string }>("select author_id from comments where id = $1", [id]);
  if (!rows[0]) return bad("Comment not found.", 404);
  if (rows[0].author_id !== user.id && !user.isAdmin) return bad("Not allowed.", 403);
  await sql("delete from comments where id = $1", [id]);
  return json({ ok: true });
}
