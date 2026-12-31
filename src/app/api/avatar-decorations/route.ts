import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { visibleAvatarFrame } from "@/lib/perks";

export async function GET(request: Request) {
  const names = [...new Set((new URL(request.url).searchParams.get("users") ?? "")
    .split(",").map((n) => n.trim().toLowerCase()).filter(Boolean))].slice(0, 60);
  if (!names.length) return json({ decorations: [] });
  const rows = await sql<{ username: string; avatar_media_id: string | null; frame: string | null; is_tester: boolean; unused?: boolean }>(
    `select u.username, p.avatar_media_id, p.customization->>'avatarFrame' as frame,
            u.is_tester
     from users u left join profiles p on p.user_id = u.id
     where lower(u.username) = any($1::text[]) and u.is_banned = false`,
    [names],
  );
  return json({
    decorations: rows.map((r) => ({
      username: r.username,
      avatarId: r.avatar_media_id,
      frame: visibleAvatarFrame(r.frame, r.username),
      tester: r.is_tester,
      isTester: r.is_tester,
    })),
  });
}
