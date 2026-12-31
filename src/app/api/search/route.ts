import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { listPosts } from "@/lib/store";

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const type = (url.searchParams.get("type") ?? "all").toLowerCase();
  const category = url.searchParams.get("category") ?? "";
  const tag = (url.searchParams.get("tag") ?? "").replace(/^#+/, "").toLowerCase();

  const wantUsers = type === "all" || type === "users";
  const wantPosts = type !== "users";
  const mediaKind = ["video", "image", "gif", "audio", "model"].includes(type) ? type : "all";

  const [users, posts] = await Promise.all([
    wantUsers
      ? sql<{
          username: string;
          display_name: string;
          bio: string;
          is_sample: boolean;
          avatar_media_id: string | null;
          subscriber_count: string;
        }>(
          `select u.username, u.display_name, u.bio, u.is_sample, p.avatar_media_id,
                  (select count(*)::text from subscriptions s where s.channel_id = u.id) as subscriber_count
           from users u left join profiles p on p.user_id = u.id
           where u.is_banned = false
             and ($1 = '' or lower(u.username) like $2 or lower(u.display_name) like $2 or lower(u.bio) like $2)
           order by (select count(*) from subscriptions s where s.channel_id = u.id) desc, u.created_at desc
           limit 24`,
          [q, `%${q.toLowerCase()}%`],
        )
      : Promise.resolve([]),
    wantPosts
      ? listPosts({
          viewerId: user?.id ?? null,
          query: q || undefined,
          category: category || undefined,
          tag: tag || undefined,
          mediaKind,
          limit: 40,
        })
      : Promise.resolve([]),
  ]);

  return json({
    users: users.map((u) => ({
      username: u.username,
      displayName: u.display_name,
      bio: u.bio,
      isSample: u.is_sample,
      avatarId: u.avatar_media_id,
      subscriberCount: Number(u.subscriber_count ?? 0),
    })),
    posts,
  });
}
