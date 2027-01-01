import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { textViolation } from "@/lib/moderation";
import { areFriends } from "@/lib/store";

export async function GET(_request: Request, context: { params: Promise<{ username: string }> }) {
  const user = await currentUser();
  if (!user) return bad("Sign in to chat.", 401);
  const { username } = await context.params;
  const targetRows = await sql<{ id: string; username: string; display_name: string; is_banned: boolean; avatar_media_id: string | null }>(
    `select u.id, u.username, u.display_name, u.is_banned, p.avatar_media_id
     from users u left join profiles p on p.user_id = u.id
     where u.username = $1`,
    [username.toLowerCase()],
  );
  const target = targetRows[0];
  if (!target || target.is_banned) return bad("Friend not found.", 404);
  if (!(await areFriends(user.id, target.id))) {
    return bad("You can only chat with accepted friends.", 403);
  }

  await sql(
    "update direct_messages set read_at = now() where sender_id = $1 and receiver_id = $2 and read_at is null",
    [target.id, user.id],
  );

  const rows = await sql<{
    id: string;
    sender_id: string;
    body: string;
    gif_url: string | null;
    gif_preview: string | null;
    created_at: string;
    sender_username: string;
    sender_display_name: string;
  }>(
    `select dm.id, dm.sender_id, dm.body, dm.gif_url, dm.gif_preview, dm.created_at,
            u.username as sender_username, u.display_name as sender_display_name
     from direct_messages dm
     join users u on u.id = dm.sender_id
     where ((dm.sender_id = $1 and dm.receiver_id = $2) or (dm.sender_id = $2 and dm.receiver_id = $1))
       and dm.removed_at is null
     order by dm.created_at asc
     limit 120`,
    [user.id, target.id],
  );

  const presence = await sql<{ online: boolean; typing: boolean }>(
    `select (u.last_seen_at is not null and u.last_seen_at > now() - interval '5 minutes') as online,
            exists(select 1 from chat_typing t where t.user_id = u.id and t.peer_id = $2 and t.typing_at > now() - interval '6 seconds') as typing
     from users u where u.id = $1`,
    [target.id, user.id],
  ).catch(() => []);

  return json({
    friend: {
      id: target.id,
      username: target.username,
      displayName: target.display_name,
      avatarId: target.avatar_media_id,
      online: Boolean(presence[0]?.online),
      typing: Boolean(presence[0]?.typing),
    },
    messages: rows.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      senderUsername: m.sender_username,
      senderDisplayName: m.sender_display_name,
      mine: m.sender_id === user.id,
      body: m.body,
      gifUrl: m.gif_url,
      gifPreview: m.gif_preview,
      createdAt: m.created_at,
    })),
  });
}

export async function POST(request: Request, context: { params: Promise<{ username: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to send messages.", 401);
  if (!rateLimit(clientKey(request, "chat"), 40, 60_000)) {
    return bad("Slow down a little before sending more messages.", 429);
  }

  const { username } = await context.params;
  const targetRows = await sql<{ id: string; is_banned: boolean }>(
    "select id, is_banned from users where username = $1",
    [username.toLowerCase()],
  );
  const target = targetRows[0];
  if (!target || target.is_banned) return bad("Friend not found.", 404);
  if (!(await areFriends(user.id, target.id))) {
    return bad("You can only chat with accepted friends.", 403);
  }

  const payload = (await request.json().catch(() => null)) as {
    body?: string;
    gifUrl?: string;
    gifPreview?: string;
  } | null;

  const bodyText = (payload?.body ?? "").trim().slice(0, 1000);
  const gifUrl = payload?.gifUrl?.trim() || null;
  const gifPreview = payload?.gifPreview?.trim() || gifUrl;

  if (!bodyText && !gifUrl) return bad("Write a message or pick a GIF.");
  if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not supported.");
  if (bodyText && textViolation(bodyText)) {
    return bad("Your message was blocked for violating our community standards.", 400);
  }

  const id = crypto.randomUUID();
  await sql(
    `insert into direct_messages (id, sender_id, receiver_id, body, gif_url, gif_preview)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, user.id, target.id, bodyText, gifUrl, gifPreview],
  );
  return json({ ok: true, id });
}
