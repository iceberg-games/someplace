import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().toLowerCase().slice(0, 40) ?? "";
  const [rows, newMembers] = await Promise.all([
    q
      ? sql<{ username: string; display_name: string; bio: string; is_sample: boolean; avatar_media_id: string | null; member_number: number | null }>(
          `select u.username, u.display_name, u.bio, u.is_sample, p.avatar_media_id, u.member_number
           from users u left join profiles p on p.user_id = u.id
           where u.is_banned = false and (u.username like $1 or lower(u.display_name) like $1)
           order by u.username limit 20`,
          [`%${q}%`],
        )
      : sql<{ username: string; display_name: string; bio: string; is_sample: boolean; avatar_media_id: string | null; member_number: number | null }>(
          `select u.username, u.display_name, u.bio, u.is_sample, p.avatar_media_id, u.member_number
           from users u left join profiles p on p.user_id = u.id
           where u.is_banned = false
           order by u.created_at desc limit 16`,
        ),
    sql<{ username: string; display_name: string; bio: string; avatar_media_id: string | null; member_number: number | null; created_at: string }>(
      `select u.username, u.display_name, u.bio, p.avatar_media_id, u.member_number, u.created_at
       from users u left join profiles p on p.user_id = u.id
       where u.is_banned = false and u.is_sample = false
       order by u.created_at desc limit 8`,
    ),
  ]);

  return json({
    users: rows.map((row) => ({
      username: row.username,
      displayName: row.display_name,
      bio: row.bio,
      isSample: row.is_sample,
      avatarId: row.avatar_media_id,
      isFoundingMember: !row.is_sample && row.member_number != null && row.member_number <= 100,
    })),
    newMembers: newMembers.map((row) => ({
      username: row.username,
      displayName: row.display_name,
      bio: row.bio,
      avatarId: row.avatar_media_id,
      isFoundingMember: row.member_number != null && row.member_number <= 100,
      createdAt: row.created_at,
    })),
  });
}
