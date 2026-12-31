import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to hide a post.", 401);
  const { id } = await context.params;
  const post = await sql("select 1 from posts where id = $1 and status = 'published'", [id]);
  if (!post.length) return bad("Post not found.", 404);
  const body = (await request.json().catch(() => null)) as { hidden?: boolean } | null;
  if (body?.hidden === false) {
    await sql("delete from hidden_posts where user_id = $1 and post_id = $2", [user.id, id]);
    return json({ ok: true, hidden: false });
  }
  await sql(
    "insert into hidden_posts (user_id, post_id) values ($1,$2) on conflict do nothing",
    [user.id, id],
  );
  return json({ ok: true, hidden: true });
}
