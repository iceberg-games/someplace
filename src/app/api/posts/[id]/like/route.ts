import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { notifyUser } from "@/lib/streaks";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to like posts.", 401);
  const { id } = await context.params;
  const exists = await sql("select 1 from likes where user_id = $1 and post_id = $2", [user.id, id]);
  let liked = false;
  if (exists.length) {
    await sql("delete from likes where user_id = $1 and post_id = $2", [user.id, id]);
  } else {
    await sql("insert into likes (user_id, post_id) values ($1,$2) on conflict do nothing", [user.id, id]);
    await sql("delete from post_dislikes where user_id = $1 and post_id = $2", [user.id, id]);
    liked = true;
    const post = await sql<{ author_id: string; title: string }>("select author_id, title from posts where id = $1", [id]);
    if (post[0]) {
      await notifyUser({
        userId: post[0].author_id,
        actorId: user.id,
        kind: "like",
        postId: id,
        message: `@${user.username} liked ${post[0].title ? `"${post[0].title.slice(0, 40)}"` : "your post"}`,
      });
    }
  }
  const [likesRow, dislikesRow] = await Promise.all([
    sql<{ n: string }>("select count(*)::text as n from likes where post_id = $1", [id]),
    sql<{ n: string }>("select count(*)::text as n from post_dislikes where post_id = $1", [id]),
  ]);
  return json({
    liked,
    disliked: false,
    likeCount: Number(likesRow[0]?.n ?? 0),
    dislikeCount: Number(dislikesRow[0]?.n ?? 0),
  });
}
