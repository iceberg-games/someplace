import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { isBlockedEitherWay } from "@/lib/store";

export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Sign in to view friends.", 401);

  const [friends, incoming, outgoing, pendingDecorations] = await Promise.all([
    sql<{ id: string; username: string; display_name: string; avatar_media_id: string | null; since: string }>(
      `select u.id, u.username, u.display_name, p.avatar_media_id, fr.updated_at as since
       from friend_requests fr
       join users u on u.id = case when fr.sender_id = $1 then fr.receiver_id else fr.sender_id end
       left join profiles p on p.user_id = u.id
       where fr.status = 'accepted' and (fr.sender_id = $1 or fr.receiver_id = $1)
         and u.is_banned = false
       order by u.display_name asc`,
      [user.id],
    ),
    sql<{ id: string; username: string; display_name: string; avatar_media_id: string | null; created_at: string }>(
      `select fr.id, u.username, u.display_name, p.avatar_media_id, fr.created_at
       from friend_requests fr
       join users u on u.id = fr.sender_id
       left join profiles p on p.user_id = u.id
       where fr.receiver_id = $1 and fr.status = 'pending' and u.is_banned = false
       order by fr.created_at desc`,
      [user.id],
    ),
    sql<{ id: string; username: string; display_name: string; avatar_media_id: string | null; created_at: string }>(
      `select fr.id, u.username, u.display_name, p.avatar_media_id, fr.created_at
       from friend_requests fr
       join users u on u.id = fr.receiver_id
       left join profiles p on p.user_id = u.id
       where fr.sender_id = $1 and fr.status = 'pending' and u.is_banned = false
       order by fr.created_at desc`,
      [user.id],
    ),
    sql<{
      id: string;
      kind: string;
      content: string;
      theme_json: unknown;
      created_at: string;
      username: string;
      display_name: string;
      avatar_media_id: string | null;
    }>(
      `select d.id, d.kind, d.content, d.theme_json, d.created_at, u.username, u.display_name, p.avatar_media_id
       from profile_decorations d
       join users u on u.id = d.author_id
       left join profiles p on p.user_id = u.id
       where d.target_user_id = $1 and d.status = 'pending' and u.is_banned = false
       order by d.created_at desc`,
      [user.id],
    ),
  ]);

  return json({
    friends: friends.map((f) => ({
      id: f.id,
      username: f.username,
      displayName: f.display_name,
      avatarId: f.avatar_media_id,
      since: f.since,
    })),
    incoming: incoming.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      avatarId: r.avatar_media_id,
      createdAt: r.created_at,
    })),
    outgoing: outgoing.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      avatarId: r.avatar_media_id,
      createdAt: r.created_at,
    })),
    pendingDecorations: pendingDecorations.map((d) => ({
      id: d.id,
      kind: d.kind,
      content: d.content,
      themeJson: d.theme_json,
      createdAt: d.created_at,
      author: { username: d.username, displayName: d.display_name, avatarId: d.avatar_media_id },
    })),
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to manage friends.", 401);

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    username?: string;
    requestId?: string;
  } | null;

  const action = body?.action ?? "";

  if (action === "request") {
    const username = (body?.username ?? "").trim().toLowerCase();
    const target = await sql<{ id: string; is_banned: boolean }>(
      "select id, is_banned from users where username = $1",
      [username],
    );
    if (!target[0] || target[0].is_banned) return bad("Profile not found.", 404);
    const targetId = target[0].id;
    if (targetId === user.id) return bad("You cannot friend yourself.");
    if (await isBlockedEitherWay(user.id, targetId)) return bad("Cannot send friend request.", 403);

    const existing = await sql<{ id: string; sender_id: string; receiver_id: string; status: string }>(
      `select id, sender_id, receiver_id, status from friend_requests
       where (sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1)`,
      [user.id, targetId],
    );

    const row = existing[0];
    if (row) {
      if (row.status === "accepted") return json({ ok: true, status: "friends", requestId: row.id });
      if (row.status === "pending" && row.sender_id === user.id) {
        return json({ ok: true, status: "outgoing", requestId: row.id });
      }
      if (row.status === "pending" && row.receiver_id === user.id) {
        // They already sent us a request; keep it pending until explicitly accepted, or tell client
        return json({ ok: true, status: "incoming", requestId: row.id });
      }
      // Re-request after decline
      await sql("delete from friend_requests where id = $1", [row.id]);
    }

    const reqId = crypto.randomUUID();
    await sql(
      "insert into friend_requests (id, sender_id, receiver_id, status) values ($1, $2, $3, 'pending')",
      [reqId, user.id, targetId],
    );
    return json({ ok: true, status: "outgoing", requestId: reqId });
  }

  if (action === "accept") {
    const requestId = body?.requestId ?? "";
    const rows = await sql<{ id: string; sender_id: string; receiver_id: string }>(
      "select id, sender_id, receiver_id from friend_requests where id = $1 and receiver_id = $2 and status = 'pending'",
      [requestId, user.id],
    );
    if (!rows[0]) return bad("Friend request not found.", 404);
    await sql("update friend_requests set status = 'accepted', updated_at = now() where id = $1", [requestId]);
    // Also follow each other so friends show up in Home feed
    await sql("insert into follows (follower_id, followee_id) values ($1,$2) on conflict do nothing", [user.id, rows[0].sender_id]);
    await sql("insert into follows (follower_id, followee_id) values ($1,$2) on conflict do nothing", [rows[0].sender_id, user.id]);
    return json({ ok: true, status: "friends" });
  }

  if (action === "decline") {
    const requestId = body?.requestId ?? "";
    const rows = await sql(
      "delete from friend_requests where id = $1 and receiver_id = $2 and status = 'pending' returning id",
      [requestId, user.id],
    );
    if (!rows.length) return bad("Friend request not found.", 404);
    return json({ ok: true, status: "none" });
  }

  if (action === "cancel") {
    const requestId = body?.requestId ?? "";
    await sql("delete from friend_requests where id = $1 and sender_id = $2 and status = 'pending'", [requestId, user.id]);
    return json({ ok: true, status: "none" });
  }

  if (action === "unfriend") {
    const username = (body?.username ?? "").trim().toLowerCase();
    const target = await sql<{ id: string }>("select id from users where username = $1", [username]);
    if (!target[0]) return bad("Profile not found.", 404);
    await sql(
      "delete from friend_requests where (sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1)",
      [user.id, target[0].id],
    );
    return json({ ok: true, status: "none" });
  }

  return bad("Unknown friend action.");
}
