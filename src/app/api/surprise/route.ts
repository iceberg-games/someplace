import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const user = await currentUser();
  const exclude = new URL(request.url).searchParams.get("exclude") ?? "";
  const rows = await sql<{ id: string }>(
    `select p.id from posts p join users u on u.id = p.author_id
     where p.status = 'published' and u.is_banned = false and p.id::text <> $2
       and ($1::uuid is null or (
         not exists (select 1 from hidden_posts h where h.user_id = $1::uuid and h.post_id = p.id)
         and not exists (select 1 from blocks b where b.blocker_id = $1::uuid and b.blocked_id = p.author_id)))
       and not exists (select 1 from game_violence_posts gv join user_personalization up on up.user_id = $1::uuid where (gv.post_id=p.id or gv.post_id=p.repost_of) and up.settings->>'hideGameViolence'='true')
     order by (coalesce(p.view_count, 0) + (select count(*) from likes l where l.post_id = p.id) * 4
               + (select count(*) from comments c where c.post_id = p.id) * 3) desc, p.created_at desc
     limit 25`,
    [user?.id ?? null, exclude],
  );
  if (!rows.length) return json({ id: null });
  // Pick randomly among the most popular posts, weighted toward the top.
  const idx = Math.floor(Math.pow(Math.random(), 1.6) * rows.length);
  return json({ id: rows[Math.min(idx, rows.length - 1)].id });
}
