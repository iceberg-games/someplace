import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to block someone.", 401);
  const body = (await request.json().catch(() => null)) as { username?: string; blocked?: boolean } | null;
  const username = (body?.username ?? "").trim().toLowerCase();
  const target = await sql<{ id: string }>("select id from users where username = $1", [username]);
  if (!target[0]) return bad("Profile not found.", 404);
  if (target[0].id === user.id) return bad("You cannot block yourself.");
  if (body?.blocked === false) {
    await sql("delete from blocks where blocker_id = $1 and blocked_id = $2", [user.id, target[0].id]);
    return json({ ok: true, blocked: false });
  }
  await sql(
    "insert into blocks (blocker_id, blocked_id) values ($1,$2) on conflict do nothing",
    [user.id, target[0].id],
  );
  await sql("delete from follows where follower_id = $1 and followee_id = $2", [user.id, target[0].id]);
  await sql("delete from follows where follower_id = $1 and followee_id = $2", [target[0].id, user.id]);
  await sql(
    "delete from friend_requests where (sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1)",
    [user.id, target[0].id],
  );
  return json({ ok: true, blocked: true });
}
