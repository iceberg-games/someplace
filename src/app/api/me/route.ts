import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { gifProvider } from "@/lib/gifs";
import { json } from "@/lib/http";
import { getProfile } from "@/lib/store";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ user: null, gifProvider: gifProvider() });
  const [profile, unreadChat, pendingFriends, pendingDecorations] = await Promise.all([
    getProfile(user.username, user.id, { viewerIsAdmin: user.isAdmin }),
    sql<{ n: string }>(
      "select count(*)::text as n from direct_messages where receiver_id = $1 and read_at is null and removed_at is null",
      [user.id],
    ),
    sql<{ n: string }>(
      "select count(*)::text as n from friend_requests where receiver_id = $1 and status = 'pending'",
      [user.id],
    ),
    sql<{ n: string }>(
      "select count(*)::text as n from profile_decorations where target_user_id = $1 and status = 'pending'",
      [user.id],
    ),
  ]);
  const unreadMessages = Number(unreadChat[0]?.n ?? 0);
  const notificationsCount = Number(pendingFriends[0]?.n ?? 0) + Number(pendingDecorations[0]?.n ?? 0);
  return json({
    user,
    profile,
    gifProvider: gifProvider(),
    unreadMessages,
    notificationsCount,
  });
}
