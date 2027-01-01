import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { bad, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in to chat with friends.", 401);

  const friends = await sql<{
    id: string;
    username: string;
    display_name: string;
    avatar_media_id: string | null;
    last_body: string | null;
    last_gif: string | null;
    last_at: string | null;
    unread_count: string;
    online: boolean;
  }>(
    `select u.id, u.username, u.display_name, p.avatar_media_id,
            lm.body as last_body,
            lm.gif_url as last_gif,
            lm.created_at as last_at,
            (
              select count(*)::text from direct_messages dm
              where dm.sender_id = u.id and dm.receiver_id = $1 and dm.read_at is null and dm.removed_at is null
            ) as unread_count,
            (u.last_seen_at is not null and u.last_seen_at > now() - interval '5 minutes') as online
     from friend_requests fr
     join users u on u.id = case when fr.sender_id = $1 then fr.receiver_id else fr.sender_id end
     left join profiles p on p.user_id = u.id
     left join lateral (
       select body, gif_url, created_at
       from direct_messages
       where ((sender_id = $1 and receiver_id = u.id) or (sender_id = u.id and receiver_id = $1))
         and removed_at is null
       order by created_at desc
       limit 1
     ) lm on true
     where fr.status = 'accepted'
       and (fr.sender_id = $1 or fr.receiver_id = $1)
       and u.is_banned = false
       and not exists (
         select 1 from blocks b
         where (b.blocker_id = $1 and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = $1)
       )
     order by coalesce(lm.created_at, fr.updated_at) desc`,
    [user.id],
  );

  const conversations = friends.map((f) => ({
    id: f.id,
    username: f.username,
    displayName: f.display_name,
    avatarId: f.avatar_media_id,
    lastMessage: f.last_body || (f.last_gif ? "[GIF]" : null),
    lastAt: f.last_at,
    unreadCount: Number(f.unread_count ?? 0),
    online: Boolean(f.online),
  }));

  const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  return json({ conversations, totalUnread });
}
