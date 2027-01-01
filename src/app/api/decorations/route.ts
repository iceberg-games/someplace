import { profileLockResponse } from "@/lib/profile-lock";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { textViolation } from "@/lib/moderation";
import { areFriends } from "@/lib/store";
import { FRIEND_STICKERS, sanitizeTheme, type Theme } from "@/lib/theme";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to decorate a friend's profile.", 401);

  const body = (await request.json().catch(() => null)) as {
    username?: string;
    kind?: string;
    content?: string;
    theme?: Partial<Theme>;
  } | null;

  const username = (body?.username ?? "").trim().toLowerCase();
  const targetRows = await sql<{ id: string; is_banned: boolean; allow_friend_decorations: boolean }>(
    `select u.id, u.is_banned, coalesce(p.allow_friend_decorations, true) as allow_friend_decorations
     from users u left join profiles p on p.user_id = u.id
     where u.username = $1`,
    [username],
  );
  const target = targetRows[0];
  if (!target || target.is_banned) return bad("Profile not found.", 404);
  const locked = await profileLockResponse(target.id);
  if (locked) return locked;
  if (target.id === user.id) return bad("Use Style Studio to customize your own profile.");
  if (!target.allow_friend_decorations) return bad("This person has turned off friend decorations.", 403);
  if (!(await areFriends(user.id, target.id))) {
    return bad("You must be accepted friends to decorate each other's profiles.", 403);
  }

  const kind = body?.kind;
  if (kind !== "sticker" && kind !== "note" && kind !== "theme") {
    return bad("Choose a sticker, wall note, or suggested theme.");
  }

  let content = "";
  let themeJson: Theme | null = null;

  if (kind === "sticker") {
    const sticker = (body?.content ?? "").trim();
    if (!FRIEND_STICKERS.includes(sticker as (typeof FRIEND_STICKERS)[number])) {
      return bad("Pick one of the available stickers.");
    }
    content = sticker;
  } else if (kind === "note") {
    content = (body?.content ?? "").trim().slice(0, 200);
    if (!content) return bad("Write a short note for their wall.");
    if (textViolation(content)) return bad("That note goes against our community standards.", 400);
  } else if (kind === "theme") {
    if (!body?.theme) return bad("Pick a theme to suggest.");
    themeJson = sanitizeTheme(body.theme);
    content = (body?.content ?? `Suggested theme: ${themeJson.name}`).trim().slice(0, 120);
    if (textViolation(content)) return bad("That note goes against our community standards.", 400);
  }

  const id = crypto.randomUUID();
  await sql(
    `insert into profile_decorations (id, target_user_id, author_id, kind, content, theme_json, status)
     values ($1, $2, $3, $4, $5, $6::jsonb, 'pending')`,
    [id, target.id, user.id, kind, content, themeJson ? JSON.stringify(themeJson) : null],
  );
  return json({ ok: true, id, status: "pending" });
}

export async function PATCH(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    action?: "approve" | "apply-theme" | "remove";
  } | null;

  const id = body?.id ?? "";
  const rows = await sql<{
    id: string;
    target_user_id: string;
    author_id: string;
    kind: string;
    theme_json: Theme | null;
  }>("select id, target_user_id, author_id, kind, theme_json from profile_decorations where id = $1", [id]);
  const dec = rows[0];
  if (!dec) return bad("Decoration not found.", 404);

  const canManage = dec.target_user_id === user.id || user.isAdmin;
  if (!canManage && !(body?.action === "remove" && dec.author_id === user.id)) {
    return bad("Not allowed.", 403);
  }

  if (!user.isOwner && user.isAdmin && dec.target_user_id !== user.id) {
    const ownerTarget = await sql<{ is_owner: boolean; username: string }>("select is_owner, username from users where id = $1", [dec.target_user_id]);
    if (ownerTarget[0] && (ownerTarget[0].is_owner || ownerTarget[0].username.toLowerCase() === "spof")) {
      return bad("Admins can't change the owner's profile.", 403);
    }
  }
  if (!(user.isAdmin || user.isOwner) || dec.target_user_id === user.id) {
    const locked = await profileLockResponse(dec.target_user_id);
    if (locked) return locked;
  }
  if (body?.action === "remove") {
    await sql("delete from profile_decorations where id = $1", [id]);
    return json({ ok: true });
  }

  if (body?.action === "approve") {
    if (dec.target_user_id !== user.id && !user.isAdmin) return bad("Only the profile owner can approve.", 403);
    await sql("update profile_decorations set status = 'approved' where id = $1", [id]);
    return json({ ok: true });
  }

  if (body?.action === "apply-theme") {
    if (dec.target_user_id !== user.id) return bad("Only the profile owner can apply a suggested theme.", 403);
    if (dec.kind !== "theme" || !dec.theme_json) return bad("That decoration is not a theme.");
    const safe = sanitizeTheme(dec.theme_json);
    if (safe.id === "owner-rainbow" && !(user.isOwner && user.username.toLowerCase() === "spof")) safe.id = "custom";
    await sql("update profiles set theme = $2::jsonb where user_id = $1", [user.id, JSON.stringify(safe)]);
    await sql("update profile_decorations set status = 'approved' where id = $1", [id]);
    return json({ ok: true, theme: safe });
  }

  return bad("Unknown action.");
}
