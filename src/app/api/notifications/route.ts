import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const rows = await sql<{
    id: string;
    kind: string;
    post_id: string | null;
    message: string;
    read_at: string | null;
    created_at: string;
    actor_username: string | null;
    actor_display_name: string | null;
    actor_avatar_id: string | null;
  }>(
    `select n.id, n.kind, n.post_id, n.message, n.read_at, n.created_at,
            u.username as actor_username, u.display_name as actor_display_name, p.avatar_media_id as actor_avatar_id
     from notifications n
     left join users u on u.id = n.actor_id
     left join profiles p on p.user_id = u.id
     where n.user_id = $1
     order by n.created_at desc
     limit 60`,
    [user.id],
  );
  return json({
    notifications: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      postId: r.post_id,
      message: r.message,
      read: Boolean(r.read_at),
      createdAt: r.created_at,
      actorUsername: r.actor_username,
      actorDisplayName: r.actor_display_name,
      actorAvatarId: r.actor_avatar_id,
    })),
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  await sql("update notifications set read_at = now() where user_id = $1 and read_at is null", [user.id]);
  return json({ ok: true });
}
