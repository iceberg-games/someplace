import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to react to posts.", 401);
  const { id } = await context.params;
  const exists = await sql("select 1 from post_dislikes where user_id = $1 and post_id = $2", [user.id, id]);
  let disliked = false;
  if (exists.length) {
    await sql("delete from post_dislikes where user_id = $1 and post_id = $2", [user.id, id]);
  } else {
    await sql("insert into post_dislikes (user_id, post_id) values ($1,$2) on conflict do nothing", [user.id, id]);
    await sql("delete from likes where user_id = $1 and post_id = $2", [user.id, id]);
    disliked = true;
  }
  const [likesRow, dislikesRow] = await Promise.all([
    sql<{ n: string }>("select count(*)::text as n from likes where post_id = $1", [id]),
    sql<{ n: string }>("select count(*)::text as n from post_dislikes where post_id = $1", [id]),
  ]);
  return json({
    disliked,
    liked: false,
    likeCount: Number(likesRow[0]?.n ?? 0),
    dislikeCount: Number(dislikesRow[0]?.n ?? 0),
  });
}
