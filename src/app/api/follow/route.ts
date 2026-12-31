import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to follow people.", 401);
  const body = (await request.json().catch(() => null)) as { username?: string } | null;
  const target = await sql<{ id: string }>("select id from users where username = $1", [body?.username?.toLowerCase() ?? ""]);
  if (!target[0] || target[0].id === user.id) return bad("That profile cannot be followed.");
  const existing = await sql("select 1 from follows where follower_id = $1 and followee_id = $2", [user.id, target[0].id]);
  if (existing.length) await sql("delete from follows where follower_id = $1 and followee_id = $2", [user.id, target[0].id]);
  else await sql("insert into follows (follower_id, followee_id) values ($1,$2)", [user.id, target[0].id]);
  return json({ following: existing.length === 0 });
}
