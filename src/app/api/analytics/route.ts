import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { bad, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in to view analytics.", 401);

  const [posts, dailyViews, dailyLikes, dailySubs, totalSubs] = await Promise.all([
    sql<{
      id: string;
      title: string;
      body: string;
      category: string;
      view_count: number;
      created_at: string;
      like_count: string;
      dislike_count: string;
      comment_count: string;
    }>(
      `select p.id, coalesce(p.title, '') as title, p.body, coalesce(p.category, 'Other') as category,
              coalesce(p.view_count, 0) as view_count, p.created_at,
              (select count(*)::text from likes l where l.post_id = p.id) as like_count,
              (select count(*)::text from post_dislikes d where d.post_id = p.id) as dislike_count,
              (select count(*)::text from comments c where c.post_id = p.id) as comment_count
       from posts p
       where p.author_id = $1 and p.status = 'published'
       order by coalesce(p.view_count, 0) desc, p.created_at desc
       limit 30`,
      [user.id],
    ),
    sql<{ day: string; n: string }>(
      `select to_char(pv.created_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::text as n
       from post_views pv join posts p on p.id = pv.post_id
       where p.author_id = $1 and pv.created_at >= now() - interval '13 days'
       group by 1 order by 1`,
      [user.id],
    ),
    sql<{ day: string; n: string }>(
      `select to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::text as n
       from likes l join posts p on p.id = l.post_id
       where p.author_id = $1 and l.created_at >= now() - interval '13 days'
       group by 1 order by 1`,
      [user.id],
    ),
    sql<{ day: string; n: string }>(
      `select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::text as n
       from subscriptions
       where channel_id = $1 and created_at >= now() - interval '13 days'
       group by 1 order by 1`,
      [user.id],
    ),
    sql<{ n: string }>("select count(*)::text as n from subscriptions where channel_id = $1", [user.id]),
  ]);

  const days: string[] = [];
  for (let i = 13; i >= 0; i--) {
    days.push(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
  }
  const mapCounts = (rows: { day: string; n: string }[]) => {
    const m = new Map(rows.map((r) => [r.day, Number(r.n)]));
    return days.map((d) => ({ day: d, count: m.get(d) ?? 0 }));
  };

  const totalViews = posts.reduce((acc, p) => acc + Number(p.view_count ?? 0), 0);
  const totalLikes = posts.reduce((acc, p) => acc + Number(p.like_count ?? 0), 0);
  const totalDislikes = posts.reduce((acc, p) => acc + Number(p.dislike_count ?? 0), 0);
  const totalComments = posts.reduce((acc, p) => acc + Number(p.comment_count ?? 0), 0);

  return json({
    summary: {
      totalViews,
      totalLikes,
      totalDislikes,
      totalComments,
      subscribers: Number(totalSubs[0]?.n ?? 0),
      postCount: posts.length,
    },
    series: {
      views: mapCounts(dailyViews),
      likes: mapCounts(dailyLikes),
      subs: mapCounts(dailySubs),
    },
    posts: posts.map((p) => ({
      id: p.id,
      title: p.title || p.body.slice(0, 60) || "Untitled post",
      category: p.category,
      views: Number(p.view_count ?? 0),
      likes: Number(p.like_count ?? 0),
      dislikes: Number(p.dislike_count ?? 0),
      comments: Number(p.comment_count ?? 0),
      createdAt: p.created_at,
    })),
  });
}
