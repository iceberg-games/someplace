import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to save posts.", 401);
  const { id } = await context.params;
  const post = await sql<{ status: string }>("select status from posts where id = $1", [id]);
  if (post[0]?.status !== "published") return bad("Post not found.", 404);
  const exists = await sql("select 1 from saved_posts where user_id = $1 and post_id = $2", [user.id, id]);
  let saved = false;
  if (exists.length) {
    await sql("delete from saved_posts where user_id = $1 and post_id = $2", [user.id, id]);
  } else {
    await sql("insert into saved_posts (user_id, post_id) values ($1, $2) on conflict do nothing", [user.id, id]);
    saved = true;
  }
  return json({ ok: true, saved });
}
