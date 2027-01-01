import { sql } from "@/lib/db";
import { sanitizeAvatarOverlay } from "@/lib/avatar-overlays";
import { json } from "@/lib/http";
import { equippedNewYear } from "@/lib/new-year-server";
import { visibleAvatarFrame } from "@/lib/perks";

export async function GET(request: Request) {
  const names = [...new Set((new URL(request.url).searchParams.get("users") ?? "")
    .split(",").map((n) => n.trim().toLowerCase()).filter(Boolean))].slice(0, 60);
  if (!names.length) return json({ decorations: [] });
  const rows = await sql<{ username: string; avatar_media_id: string | null; frame: string | null; overlay: string | null; is_tester: boolean; is_owner: boolean; online: boolean; unused?: boolean }>(
    `select u.username, p.avatar_media_id, p.customization->>'avatarFrame' as frame, p.customization->>'avatarOverlay' as overlay,
            (u.last_seen_at is not null and u.last_seen_at > now() - interval '5 minutes') as online,
            u.is_tester, u.is_owner
     from users u left join profiles p on p.user_id = u.id
     where lower(u.username) = any($1::text[]) and u.is_banned = false`,
    [names],
  );
  const seasonal = await equippedNewYear(names);
  return json({
    decorations: rows.map((r) => ({
      username: r.username,
      avatarId: r.avatar_media_id,
      frame: visibleAvatarFrame(r.frame, r.username),
      overlay: r.overlay === "owner-rainbow" && !(r.is_owner && r.username.toLowerCase() === "spof") ? "none" : sanitizeAvatarOverlay(r.overlay),
      tester: r.is_tester,
      isTester: r.is_tester,
      online: Boolean(r.online),
      newYear: seasonal[r.username.toLowerCase()] ?? {},
    })),
  });
}
