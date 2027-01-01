import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET() {
  const rows = await sql<{
    id: string;
    username: string;
    display_name: string;
    avatar_media_id: string | null;
    subs_total: string;
    subs_week: string;
    likes_week: string;
    posts_week: string;
    online: boolean;
  }>(
    `select u.id, u.username, u.display_name, p.avatar_media_id,
       (select count(*)::text from subscriptions s where s.channel_id = u.id) as subs_total,
       (select count(*)::text from subscriptions s where s.channel_id = u.id and s.created_at > now() - interval '7 days') as subs_week,
       (select count(*)::text from likes l join posts po on po.id = l.post_id
          where po.author_id = u.id and l.created_at > now() - interval '7 days') as likes_week,
       (select count(*)::text from posts po where po.author_id = u.id and po.status = 'published'
          and po.created_at > now() - interval '7 days') as posts_week,
       (u.last_seen_at is not null and u.last_seen_at > now() - interval '5 minutes') as online
     from users u left join profiles p on p.user_id = u.id
     where u.is_banned = false
     order by (
       (select count(*) from subscriptions s where s.channel_id = u.id and s.created_at > now() - interval '7 days') * 3
       + (select count(*) from likes l join posts po on po.id = l.post_id where po.author_id = u.id and l.created_at > now() - interval '7 days')
     ) desc,
     (select count(*) from subscriptions s where s.channel_id = u.id) desc,
     u.created_at asc
     limit 20`,
  );
  return json({
    creators: rows.map((r, i) => ({
      rank: i + 1,
      username: r.username,
      displayName: r.display_name,
      avatarId: r.avatar_media_id,
      subscribers: Number(r.subs_total),
      subscribersWeek: Number(r.subs_week),
      likesWeek: Number(r.likes_week),
      postsWeek: Number(r.posts_week),
      online: Boolean(r.online),
    })),
  });
}
