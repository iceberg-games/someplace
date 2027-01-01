import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { areFriends } from "@/lib/store";

export async function POST(request: Request, context: { params: Promise<{ username: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to chat.", 401);
  const { username } = await context.params;
  const target = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [username.toLowerCase()]);
  if (!target[0]) return bad("Friend not found.", 404);
  if (!(await areFriends(user.id, target[0].id))) return bad("You can only chat with accepted friends.", 403);
  await sql(
    `insert into chat_typing (user_id, peer_id, typing_at) values ($1, $2, now())
     on conflict (user_id, peer_id) do update set typing_at = now()`,
    [user.id, target[0].id],
  );
  return json({ ok: true });
}
