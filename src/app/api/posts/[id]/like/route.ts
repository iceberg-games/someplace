import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to like posts.", 401);
  const { id } = await context.params;
  const post = await sql<{ status: string }>("select status from posts where id = $1", [id]);
  if (post[0]?.status !== "published") return bad("Post not found.", 404);
  const existing = await sql("select 1 from likes where user_id = $1 and post_id = $2", [user.id, id]);
  if (existing.length) await sql("delete from likes where user_id = $1 and post_id = $2", [user.id, id]);
  else await sql("insert into likes (user_id, post_id) values ($1,$2)", [user.id, id]);
  const count = await sql<{ n: string }>("select count(*)::text as n from likes where post_id = $1", [id]);
  return json({ liked: existing.length === 0, likeCount: Number(count[0]?.n ?? 0) });
}
