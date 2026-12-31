import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { notifyUser } from "@/lib/streaks";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to subscribe.", 401);
  const body = (await request.json().catch(() => null)) as { username?: string } | null;
  const username = body?.username?.trim().toLowerCase() ?? "";
  const target = await sql<{ id: string }>(
    "select id from users where username = $1 and is_banned = false",
    [username],
  );
  if (!target[0]) return bad("Channel not found.", 404);
  const channelId = target[0].id;
  if (channelId === user.id) return bad("You cannot subscribe to your own channel.");

  const exists = await sql(
    "select 1 from subscriptions where subscriber_id = $1 and channel_id = $2",
    [user.id, channelId],
  );
  let subscribed = false;
  if (exists.length) {
    await sql("delete from subscriptions where subscriber_id = $1 and channel_id = $2", [user.id, channelId]);
  } else {
    await sql(
      "insert into subscriptions (subscriber_id, channel_id) values ($1, $2) on conflict do nothing",
      [user.id, channelId],
    );
    await sql(
      "insert into follows (follower_id, followee_id) values ($1, $2) on conflict do nothing",
      [user.id, channelId],
    );
    subscribed = true;
    await notifyUser({
      userId: channelId,
      actorId: user.id,
      kind: "subscribe",
      message: `@${user.username} subscribed to your channel!`,
    });
  }
  const cnt = await sql<{ n: string }>("select count(*)::text as n from subscriptions where channel_id = $1", [channelId]);
  return json({ ok: true, subscribed, subscriberCount: Number(cnt[0]?.n ?? 0) });
}
