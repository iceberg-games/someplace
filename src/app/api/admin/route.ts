import { POST as profileAction } from "./profile-actions/route";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { banUserWithIps, isIpBanEnabled, unbanUser } from "@/lib/ipban";
import { BLOCK_VIOLATION } from "@/lib/limits";

export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin && !user?.isOwner) return bad("Admins only.", 403);
  const [items, reports, posts, comments, messages, decorations, users, bannedIps] = await Promise.all([
    sql(
      `select m.id, m.kind, m.reason, m.check_one, m.check_two, m.status, m.created_at, m.post_id, u.username
       from moderation_items m join users u on u.id = m.author_id
       order by m.created_at desc limit 60`,
    ),
    sql(
      `select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, u.username
       from reports r join users u on u.id = r.reporter_id
       order by r.created_at desc limit 60`,
    ),
    sql(
      `select p.id, p.body, p.status, p.created_at, u.username,
              coalesce((select string_agg(m.kind, ', ') from post_media pm join media m on m.id = pm.media_id where pm.post_id = p.id), '') as media_kinds
       from posts p join users u on u.id = p.author_id
       where p.status <> 'removed'
       order by p.created_at desc limit 60`,
    ),
    sql(
      `select c.id, c.body, c.post_id, c.created_at, u.username
       from comments c join users u on u.id = c.author_id
       order by c.created_at desc limit 40`,
    ),
    sql(
      `select dm.id, dm.body, dm.gif_url, dm.created_at, su.username as sender, ru.username as receiver
       from direct_messages dm
       join users su on su.id = dm.sender_id
       join users ru on ru.id = dm.receiver_id
       where dm.removed_at is null
       order by dm.created_at desc limit 40`,
    ),
    sql(
      `select d.id, d.kind, d.content, d.status, d.created_at, au.username as author, tu.username as target
       from profile_decorations d
       join users au on au.id = d.author_id
       join users tu on tu.id = d.target_user_id
       order by d.created_at desc limit 40`,
    ),
    sql(
      `select id, username, display_name, google_email, is_admin, is_owner, is_tester, profile_locked, is_banned, ban_reason, is_sample, created_at
       from users
       order by created_at desc limit 80`,
    ),
    sql(
      `select b.id, b.ip_address, b.user_agent, b.reason, b.created_at, u.username
       from banned_ips b left join users u on u.id = b.user_id
       order by b.created_at desc limit 60`,
    ),
  ]);
  const moderationLog = await sql("select * from moderation_log order by created_at desc limit 60");
  return json({
    moderationLog,
    ipBanEnabled: isIpBanEnabled(),
    isOwner: user.isOwner,
    items,
    reports,
    posts,
    comments,
    messages,
    decorations,
    users,
    bannedIps,
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    id?: string;
    claim?: string;
    confirm?: boolean;
    notify?: boolean;
    reason?: string;
    username?: string;
  } | null;

  if (body?.action === "claim") {
    if (!user) return bad("Sign in first.", 401);
    const expected = process.env.SOMEPLACE_ADMIN_CLAIM?.trim() ?? "";
    if (!expected || body.claim !== expected) return bad("That claim code did not match.", 403);
    await sql("update users set is_admin = true where id = $1", [user.id]);
    return json({ ok: true });
  }

  if (!user?.isAdmin && !user?.isOwner) return bad("Admins only.", 403);
  const id = body?.id ?? "";

  if (body?.action === "approve") {
    const item = await sql<{ post_id: string | null }>("select post_id from moderation_items where id = $1", [id]);
    if (item[0]?.post_id) await sql("update posts set status = 'published', block_message = null where id = $1", [item[0].post_id]);
    await sql("update moderation_items set status = 'approved' where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove") {
    const item = await sql<{ post_id: string | null }>("select post_id from moderation_items where id = $1", [id]);
    if (item[0]?.post_id) {
      await sql("update posts set status = 'blocked', block_message = $2 where id = $1", [item[0].post_id, BLOCK_VIOLATION]);
    }
    await sql("update moderation_items set status = 'removed' where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove-post") {
    const post = await sql("select 1 from posts where id = $1", [id]);
    if (!post.length) return bad("Post not found.", 404);
    await sql("update posts set status = 'removed', block_message = $2 where id = $1", [id, BLOCK_VIOLATION]);
    await sql("update reports set status = 'closed' where target_type = 'post' and target_id = $1 and status = 'open'", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove-comment") {
    await sql("delete from comments where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove-message") {
    await sql("update direct_messages set removed_at = now(), removed_by = $2 where id = $1", [id, user.id]);
    return json({ ok: true });
  }
  if (body?.action === "remove-decoration") {
    if (!user.isOwner) {
      const targets = await sql<{ is_owner: boolean; username: string }>(
        "select u.is_owner, u.username from profile_decorations d join users u on u.id = d.target_user_id where d.id = $1", [id]);
      if (targets[0] && (targets[0].is_owner || targets[0].username.toLowerCase() === "spof")) {
        return bad("Admins can't change the owner's profile.", 403);
      }
    }
    await sql("delete from profile_decorations where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "clear-profile" || body?.action === "reset-profile") {
    return profileAction(new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify({ ...body, action: "reset-profile" }),
    }));
  }
  if (body?.action === "ban-user") {
    let targetId = id;
    if (!targetId && body?.username) {
      const u = await sql<{ id: string }>("select id from users where username = $1", [body.username.toLowerCase()]);
      targetId = u[0]?.id ?? "";
    }
    if (!targetId) return bad("User not found.", 404);
    if (targetId === user.id) return bad("You cannot ban yourself.");
    const target = await sql<{ is_owner: boolean }>("select is_owner from users where id = $1", [targetId]);
    if (!target[0]) return bad("User not found.", 404);
    if (target[0].is_owner) return bad("Cannot ban an owner account.", 403);
    const result = await banUserWithIps(targetId, user.id, body?.reason ?? "");
    return json({ ok: true, recordedIps: result.recordedIps, ipBanEnabled: isIpBanEnabled() });
  }
  if (body?.action === "unban-user") {
    let targetId = id;
    if (!targetId && body?.username) {
      const u = await sql<{ id: string }>("select id from users where username = $1", [body.username.toLowerCase()]);
      targetId = u[0]?.id ?? "";
    }
    if (!targetId) return bad("User not found.", 404);
    await unbanUser(targetId);
    return json({ ok: true });
  }
  if (body?.action === "close-report") {
    await sql("update reports set status = 'closed' where id = $1", [id]);
    return json({ ok: true });
  }
  return bad("Unknown action.");
}
