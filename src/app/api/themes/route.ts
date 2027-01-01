import { profileLockResponse } from "@/lib/profile-lock";
import { isOwnerFrameAccount } from "@/lib/perks";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { sanitizeCustomization, sanitizeTheme, type ProfileCustomization, type Theme } from "@/lib/theme";

export async function GET() {
  const rows = await sql<{
    id: string;
    name: string;
    description: string;
    theme_json: Theme;
    customization_json: ProfileCustomization;
    uses_count: number;
    created_at: string;
    username: string;
    display_name: string;
  }>(
    `select st.id, st.name, st.description, st.theme_json, st.customization_json, st.uses_count, st.created_at,
            u.username, u.display_name
     from shared_themes st join users u on u.id = st.author_id
     where u.is_banned = false
     order by st.uses_count desc, st.created_at desc
     limit 48`,
  );
  return json({
    themes: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      theme: sanitizeTheme(r.theme_json),
      customization: sanitizeCustomization(r.customization_json),
      usesCount: Number(r.uses_count ?? 0),
      createdAt: r.created_at,
      authorUsername: r.username,
      authorDisplayName: r.display_name,
    })),
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in first.", 401);
  const locked = await profileLockResponse(user.id);
  if (locked) return locked;
  const body = (await request.json().catch(() => null)) as {
    action?: "publish" | "use" | "delete";
    id?: string;
    name?: string;
    description?: string;
    theme?: Partial<Theme>;
    customization?: Partial<ProfileCustomization>;
  } | null;

  if (body?.action === "use" && body.id) {
    const rows = await sql<{ theme_json: Theme; customization_json: ProfileCustomization }>(
      "update shared_themes set uses_count = uses_count + 1 where id = $1 returning theme_json, customization_json",
      [body.id],
    );
    if (!rows[0]) return bad("Theme not found.", 404);
    const theme = sanitizeTheme(rows[0].theme_json);
    const customization = sanitizeCustomization(rows[0].customization_json);
    if (customization.avatarFrame === "owner" && !(user.isOwner && isOwnerFrameAccount(user.username))) {
      customization.avatarFrame = "none";
    }
    if (!(user.isOwner && isOwnerFrameAccount(user.username))) {
      if (customization.avatarOverlay === "owner-rainbow") customization.avatarOverlay = "none";
      if (theme.id === "owner-rainbow") theme.id = "custom";
    }
    await sql(
      "update profiles set theme = $2::jsonb, customization = $3::jsonb where user_id = $1",
      [user.id, JSON.stringify(theme), JSON.stringify(customization)],
    );
    return json({ ok: true, theme, customization });
  }

  if (body?.action === "delete" && body.id) {
    await sql("delete from shared_themes where id = $1 and (author_id = $2 or $3::boolean)", [
      body.id,
      user.id,
      user.isAdmin,
    ]);
    return json({ ok: true });
  }

  const name = (body?.name ?? "").trim().slice(0, 40);
  if (!name) return bad("Give your theme a name.");
  const description = (body?.description ?? "").trim().slice(0, 140);
  const theme = sanitizeTheme({ ...(body?.theme ?? {}), name });
  const customization = sanitizeCustomization(body?.customization ?? {});
  if (!(user.isOwner && isOwnerFrameAccount(user.username))) {
    if (customization.avatarOverlay === "owner-rainbow") customization.avatarOverlay = "none";
    if (theme.id === "owner-rainbow") theme.id = "custom";
  }
  const id = crypto.randomUUID();
  await sql(
    `insert into shared_themes (id, author_id, name, description, theme_json, customization_json)
     values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
    [id, user.id, name, description, JSON.stringify(theme), JSON.stringify(customization)],
  );
  return json({ ok: true, id });
}
