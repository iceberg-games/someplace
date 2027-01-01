import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { REACTION_EMOJIS } from "@/lib/theme";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to react.", 401);
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { emoji?: string } | null;
  const emoji = (body?.emoji ?? "").trim();
  if (!REACTION_EMOJIS.includes(emoji as (typeof REACTION_EMOJIS)[number])) {
    return bad("Pick one of the available reactions.");
  }
  const comment = await sql("select 1 from comments where id = $1", [id]);
  if (!comment.length) return bad("Comment not found.", 404);
  const exists = await sql(
    "select 1 from comment_reactions where user_id = $1 and comment_id = $2 and emoji = $3",
    [user.id, id, emoji],
  );
  if (exists.length) {
    await sql("delete from comment_reactions where user_id = $1 and comment_id = $2 and emoji = $3", [user.id, id, emoji]);
  } else {
    await sql("insert into comment_reactions (user_id, comment_id, emoji) values ($1, $2, $3) on conflict do nothing", [user.id, id, emoji]);
  }
  const rows = await sql<{ emoji: string; cnt: string; reacted: boolean }>(
    `select emoji, count(*)::text as cnt, bool_or(user_id = $2) as reacted
     from comment_reactions where comment_id = $1
     group by emoji order by count(*) desc, emoji asc`,
    [id, user.id],
  );
  return json({
    reactions: rows.map((r) => ({ emoji: r.emoji, count: Number(r.cnt), reacted: Boolean(r.reacted) })),
  });
}
