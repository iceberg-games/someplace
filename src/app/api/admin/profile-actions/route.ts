import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { ensureProfile } from "@/lib/store";
import { DEFAULT_CUSTOMIZATION, DEFAULT_SECTIONS, DEFAULT_THEME } from "@/lib/theme";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isOwner)) return bad("Owner or admins only.", 403);

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    id?: string;
    username?: string;
    confirm?: boolean;
    notify?: boolean;
  } | null;
  if (!body) return bad("Invalid request.");

  const targets = body.id && uuid.test(body.id)
    ? await sql<{ id: string; username: string; is_owner: boolean }>("select id, username, is_owner from users where id = $1", [body.id])
    : !body.id && body.username
      ? await sql<{ id: string; username: string; is_owner: boolean }>("select id, username, is_owner from users where lower(username) = $1", [String(body.username).trim().replace(/^@/, "").toLowerCase()])
      : [];
  const target = targets[0];
  if (!target) return bad("User not found.", 404);
  const targetOwner = target.is_owner || target.username.toLowerCase() === "spof";

  if (body.action === "grant-tester" || body.action === "revoke-tester") {
    const grant = body.action === "grant-tester";
    await sql(
      `with changed as (
         update users set is_tester = $2 where id = $1 returning id
       )
       insert into moderation_log (id, actor_id, actor_username, target_id, target_username, action, details)
       select $3::uuid, $4::uuid, $5, changed.id, $6, $7, $8 from changed`,
      [target.id, grant, crypto.randomUUID(), user.id, user.username, target.username, body.action,
        grant ? "Granted tester role and TESTERS sash" : "Revoked tester role and TESTERS sash"],
    );
    return json({ ok: true, isTester: grant });
  }

  if (body.action === "lock-profile" || body.action === "unlock-profile") {
    if (targetOwner && !user.isOwner) return bad("Admins can't lock or unlock the owner's profile.", 403);
    const locked = body.action === "lock-profile";
    const rows = await sql(
      `with changed as (
         update users set profile_locked = $2
         where id = $1 and ($7::boolean or (is_owner = false and lower(username) <> 'spof'))
         returning id
       )
       insert into moderation_log (id, actor_id, actor_username, target_id, target_username, action, details)
       select $3::uuid, $4::uuid, $5, changed.id, $6, $8, $9 from changed
       returning id`,
      [target.id, locked, crypto.randomUUID(), user.id, user.username, target.username, user.isOwner,
       body.action, locked ? "Locked profile editing" : "Unlocked profile editing"],
    );
    if (!rows.length) return bad("Couldn't change profile editing permissions.", 403);
    return json({ ok: true, locked });
  }

  if (body.action !== "reset-profile") return bad("Unknown action.");
  if (targetOwner && !user.isOwner) return bad("Admins can't reset the owner's profile.", 403);
  if (body.confirm !== true) return bad("Confirm that you want to reset this profile.");

  await ensureProfile(target.id);
  const defaults = {
    ...DEFAULT_CUSTOMIZATION,
    avatarFrame: targetOwner && target.username.toLowerCase() === "spof" ? "owner" : "none",
  };

  const rows = await sql(
    `with target as (
       select id from users
       where id = $1 and ($8::boolean or (is_owner = false and lower(username) <> 'spof'))
     ),
     reset_user as (
       update users set bio = '' where id in (select id from target) returning id
     ),
     reset_profile as (
       update profiles set
         avatar_media_id = null, banner_media_id = null, song_media_id = null, background_media_id = null,
         trailer_media_id = null, featured_post_id = null, pinned_post_id = null,
         ticker_text = '', ticker_speed = 22, ticker_color = '', ticker_font = 'ui',
         theme = $2::jsonb, saved_styles = '[]'::jsonb, apply_theme_to_app = false,
         sections = $3::jsonb, top_friend_ids = '[]'::jsonb, layout = 'comfortable',
         allow_friend_decorations = true, badges = '[]'::jsonb, customization = $4::jsonb,
         channel_accent = '', playlist_media_ids = '[]'::jsonb, custom_reactions = '[]'::jsonb,
         widgets = '{}'::jsonb
       where user_id in (select id from target)
       returning user_id
     ),
     clear_decorations as (
       delete from profile_decorations where target_user_id in (select id from reset_user) returning id
     ),
     notify as (
       insert into notifications (id, user_id, actor_id, kind, message)
       select $5::uuid, id, $6::uuid, 'moderation', 'Your profile was reset by a moderator'
       from reset_user where $9::boolean
       returning id
     )
     insert into moderation_log (id, actor_id, actor_username, target_id, target_username, action, details)
     select $7::uuid, $6::uuid, $10, reset_profile.user_id, $11, 'reset-profile', $12
     from reset_profile
     returning id`,
    [
      target.id,
      JSON.stringify(DEFAULT_THEME),
      JSON.stringify(DEFAULT_SECTIONS),
      JSON.stringify(defaults),
      crypto.randomUUID(),
      user.id,
      crypto.randomUUID(),
      user.isOwner,
      body.notify === true,
      user.username,
      target.username,
      body.notify === true ? "Profile reset to defaults; user notified" : "Profile reset to defaults; no notification sent",
    ],
  );
  if (!rows.length) return bad("Couldn't reset this profile.", 403);
  await sql("delete from post_styles where post_id in (select id from posts where author_id=$1)",[target.id]);
  await sql("update user_personalization set settings = jsonb_build_object('showGameViolence',coalesce(settings->'showGameViolence','false'::jsonb),'hideGameViolence',coalesce(settings->'hideGameViolence','false'::jsonb)),updated_at=now() where user_id=$1",[ target.id]);
  return json({ ok: true });
}
