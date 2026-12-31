import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { LIMITS } from "@/lib/limits";
import { moderateUpload } from "@/lib/moderation";
import { ensureProfile, uploadRoom } from "@/lib/store";
import {
  DEFAULT_SECTIONS,
  PROFILE_BADGES,
  sanitizeCustomization,
  sanitizeTheme,
  type ProfileCustomization,
  type Theme,
} from "@/lib/theme";
import { classifyUpload, imageTooLarge, sniff } from "@/lib/uploads";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const session = await currentUser();
  if (!session) return bad("Sign in to edit your profile.", 401);
  const user = session;
  await ensureProfile(user.id);
  const form = await request.formData();

  const displayName = String(form.get("displayName") ?? user.displayName).trim().slice(0, 40) || user.displayName;
  const bio = String(form.get("bio") ?? "").slice(0, LIMITS.bio);
  const tickerText = String(form.get("tickerText") ?? "").slice(0, LIMITS.ticker);
  const tickerSpeed = Math.min(40, Math.max(8, Number(form.get("tickerSpeed") ?? 22) || 22));
  const tickerColor = String(form.get("tickerColor") ?? "").slice(0, 7);
  const tickerFont = String(form.get("tickerFont") ?? "ui").slice(0, 20);
  const layout = form.get("layout") === "compact" ? "compact" : "comfortable";
  const applyThemeToApp = form.get("applyThemeToApp") === "true";
  const allowFriendDecorations = form.get("allowFriendDecorations") !== "false";

  const theme = sanitizeTheme(JSON.parse(String(form.get("theme") ?? "null")) as Theme);

  let customization: ProfileCustomization = sanitizeCustomization(null);
  try {
    customization = sanitizeCustomization(JSON.parse(String(form.get("customization") ?? "null")));
  } catch {
    customization = sanitizeCustomization(null);
  }

  let badges: string[] = [];
  try {
    const parsed = JSON.parse(String(form.get("badges") ?? "[]"));
    const allowed = new Set<string>(PROFILE_BADGES.map((b) => b.id));
    if (Array.isArray(parsed)) {
      badges = parsed.filter((b): b is string => typeof b === "string" && allowed.has(b)).slice(0, 8);
    }
  } catch {
    badges = [];
  }

  let pinnedPostId: string | null = null;
  const rawPinned = String(form.get("pinnedPostId") ?? "").trim();
  if (rawPinned) {
    const check = await sql<{ id: string }>(
      "select id from posts where id = $1 and author_id = $2 and status = 'published'",
      [rawPinned, user.id],
    );
    if (check[0]) pinnedPostId = check[0].id;
  }

  let sections = DEFAULT_SECTIONS;
  try {
    const parsed = JSON.parse(String(form.get("sections") ?? "null"));
    if (Array.isArray(parsed)) {
      sections = parsed
        .filter((item) => item && typeof item.id === "string")
        .map((item) => ({ id: String(item.id), label: String(item.label ?? item.id), visible: item.visible !== false }));
    }
  } catch {
    sections = DEFAULT_SECTIONS;
  }

  let savedStyles: Theme[] = [];
  try {
    const parsed = JSON.parse(String(form.get("savedStyles") ?? "[]"));
    if (Array.isArray(parsed)) savedStyles = parsed.slice(0, 12).map((item) => sanitizeTheme(item));
  } catch {
    savedStyles = [];
  }

  const topFriendIds: string[] = [];
  try {
    const names = JSON.parse(String(form.get("topFriends") ?? "[]"));
    if (Array.isArray(names)) {
      for (const name of names.slice(0, 8)) {
        const row = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [
          String(name).toLowerCase(),
        ]);
        if (row[0] && row[0].id !== user.id) topFriendIds.push(row[0].id);
      }
    }
  } catch {
    // ignore
  }

  async function saveFile(
    field: string,
    slot: "avatar_media_id" | "banner_media_id" | "song_media_id" | "background_media_id",
  ) {
    const file = form.get(field);
    if (!(file instanceof File) || file.size === 0) return;
    const bytes = Buffer.from(await file.arrayBuffer());
    const classified = classifyUpload(file.name, file.type, bytes.length);
    if ("error" in classified) throw new Error(classified.error);
    if (slot === "song_media_id" && classified.kind !== "audio") throw new Error("Profile songs need an audio file.");
    if (slot === "banner_media_id" && classified.kind !== "image" && classified.kind !== "video") {
      throw new Error("Banners need an image or video file.");
    }
    if ((slot === "avatar_media_id" || slot === "background_media_id") && classified.kind !== "image") {
      throw new Error("Pictures need an image file.");
    }
    if (!sniff(bytes, classified.kind, file.name)) throw new Error("That file did not look right.");
    if (classified.kind === "image" && imageTooLarge(bytes)) throw new Error("That image is too large to check.");
    const room = await uploadRoom(user.id, bytes.length);
    if (room) throw new Error(room);
    const decision = await moderateUpload({
      body: `${displayName} ${bio}`,
      filename: file.name,
      mime: classified.mime,
      kind: classified.kind,
      bytes,
      declaredOriginal: form.get("declaredOriginal") === "true",
      declaredRights: form.get("declaredRights") === "true",
    });
    if (decision.status === "blocked" || decision.status === "failed") {
      throw new Error(decision.message || "Something went wrong");
    }
    const id = crypto.randomUUID();
    await sql(
      `insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download)
       values ($1,$2,$3,$4,$5,$6,$7,false)`,
      [id, user.id, classified.kind, classified.mime, file.name.slice(0, 120), bytes, bytes.length],
    );
    await sql(`update profiles set ${slot} = $2 where user_id = $1`, [user.id, id]);
    if (decision.status === "review") {
      await sql(
        `insert into moderation_items (id, media_id, author_id, kind, reason, check_one, check_two, status)
         values ($1,$2,$3,$4,$5,$6,$7,'open')`,
        [crypto.randomUUID(), id, user.id, classified.kind, decision.reason, decision.checkOne, decision.checkTwo],
      );
    }
  }

  try {
    await saveFile("avatar", "avatar_media_id");
    await saveFile("banner", "banner_media_id");
    await saveFile("song", "song_media_id");
    await saveFile("backgroundImage", "background_media_id");
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Something went wrong");
  }

  if (form.get("clearBackgroundImage") === "true") {
    await sql("update profiles set background_media_id = null where user_id = $1", [user.id]);
  }

  await sql("update users set display_name = $2, bio = $3 where id = $1", [user.id, displayName, bio]);
  await sql(
    `update profiles
     set ticker_text = $2, ticker_speed = $3, ticker_color = $4, ticker_font = $5, theme = $6::jsonb,
         saved_styles = $7::jsonb, apply_theme_to_app = $8, sections = $9::jsonb, top_friend_ids = $10::jsonb,
         layout = $11, allow_friend_decorations = $12, pinned_post_id = $13, badges = $14::jsonb, customization = $15::jsonb
     where user_id = $1`,
    [
      user.id,
      tickerText,
      tickerSpeed,
      tickerColor,
      tickerFont,
      JSON.stringify(theme),
      JSON.stringify(savedStyles),
      applyThemeToApp,
      JSON.stringify(sections),
      JSON.stringify(topFriendIds),
      layout,
      allowFriendDecorations,
      pinnedPostId,
      JSON.stringify(badges),
      JSON.stringify(customization),
    ],
  );
  return json({ ok: true });
}
