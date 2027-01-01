import type { NextResponse } from "next/server";

import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { NEW_YEAR_EVENTS, activeNewYearEvent, findNewYearItem, isNewYearActive, seasonalKey } from "@/lib/new-year";
import { ensureNewYearGrants, equippedNewYear } from "@/lib/new-year-server";
import { DEFAULT_PERSONALIZATION, ICON_COOKIE } from "@/lib/personalization";

export const dynamic = "force-dynamic";

async function state(user: Awaited<ReturnType<typeof currentUser>>) {
  const owned = user
    ? (await sql<{ item_id: string }>("select item_id from new_year_inventory where user_id = $1 order by claimed_at, item_id", [user.id])).map((r) => r.item_id)
    : [];
  const equipped = user ? (await equippedNewYear([user.username]))[user.username.toLowerCase()] ?? {} : {};
  if (user) {
    const rows = await sql<{ icon: string | null }>("select settings->>'icon' as icon from user_personalization where user_id=$1", [user.id]);
    const icon = findNewYearItem(rows[0]?.icon);
    if (icon && icon.slot === "icon" && owned.includes(icon.id)) equipped.icon = icon.id;
  }
  const now = Date.now();
  return { signedIn: Boolean(user), username: user?.username ?? null, owned, equipped, now, activeYear: activeNewYearEvent(now)?.year ?? null };
}

export async function GET() {
  await ensureNewYearGrants();
  return json(await state(await currentUser()));
}

async function handlePost(request: Request, cookie: { user?: Awaited<ReturnType<typeof currentUser>> }): Promise<NextResponse> {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to claim New Year cosmetics.", 401);
  await ensureNewYearGrants();
  const body = await request.json().catch(() => null) as { action?: string; itemId?: string; year?: number; slot?: string } | null;
  if (!body || typeof body !== "object") return bad("Choose a New Year item.");
  cookie.user = user;

  if (body.action === "claim" || body.action === "claim-all") {
    const item = findNewYearItem(body.itemId);
    const event = body.action === "claim-all"
      ? (typeof body.year === "number" && Object.hasOwn(NEW_YEAR_EVENTS, String(body.year)) ? NEW_YEAR_EVENTS[String(body.year)] : undefined)
      : item ? NEW_YEAR_EVENTS[String(seasonalKey(item))] : undefined;
    if (!event) return bad("That New Year item doesn't exist.");
    if (!isNewYearActive(event)) return bad("This New Year event isn't open for claiming.", 403);
    const ids = body.action === "claim-all" ? event.items.map((i) => i.id) : [item!.id];
    await sql(
      "insert into new_year_inventory(user_id, item_id) select $1::uuid, x.item from unnest($2::text[]) as x(item) " +
      "where clock_timestamp() >= $3::timestamptz and clock_timestamp() < $4::timestamptz on conflict do nothing",
      [user.id, ids, event.startsAt, event.endsAt],
    );
    const saved = await sql<{ item_id: string }>("select item_id from new_year_inventory where user_id=$1 and item_id=any($2::text[])", [user.id, ids]);
    if (saved.length !== ids.length) return bad("This New Year event isn't open for claiming.", 403);
    if (item && body.action === "claim") {
      await equip(user.id, item.slot, item.id);
    } else {
      // Automatically show the first claimed items without replacing anything already equipped.
      const defaults = event.kind === "birthday" ? [] : ["crown", "frame", "badge", "banner-fireworks"].map((art) => event.items.find((i) => i.art === art)).filter((i) => i !== undefined);
      for (const d of defaults) {
        await sql(
          "insert into new_year_equipped(user_id,slot,item_id) select user_id,$2::text,item_id from new_year_inventory where user_id=$1 and item_id=$3 on conflict(user_id,slot) do nothing",
          [user.id, d.slot, d.id],
        );
      }
    }
    return json(await state(user));
  }

  if (body.action === "equip") {
    const item = findNewYearItem(body.itemId);
    if (!item) return bad("That New Year item doesn't exist.");
    if (!(await equip(user.id, item.slot, item.id))) return bad("You don't own that New Year item.", 403);
    return json(await state(user));
  }

  if (body.action === "unequip") {
    if (body.slot !== "avatar" && body.slot !== "frame" && body.slot !== "badge" && body.slot !== "banner" && body.slot !== "icon") return bad("Choose a decoration to remove.");
    if (body.slot === "icon") {
      const current = await state(user);
      if (current.equipped.icon) await setIcon(user.id, "classic");
      return iconResponse(user);
    }
    await sql("delete from new_year_equipped where user_id=$1 and slot=$2", [user.id, body.slot]);
    return json(await state(user));
  }
  return bad("Unknown action.");
}

async function equip(userId: string, slot: string, itemId: string): Promise<boolean> {
  if (slot === "icon") {
    const owned = await sql("select 1 from new_year_inventory where user_id=$1 and item_id=$2", [userId, itemId]);
    if (!owned.length) return false;
    await setIcon(userId, itemId);
    return true;
  }
  const rows = await sql(
    "insert into new_year_equipped(user_id,slot,item_id) select user_id,$2::text,item_id from new_year_inventory where user_id=$1 and item_id=$3 " +
    "on conflict(user_id,slot) do update set item_id=excluded.item_id returning item_id",
    [userId, slot, itemId],
  );
  return rows.length > 0;
}

export async function POST(request: Request) {
  const cookie: { user?: Awaited<ReturnType<typeof currentUser>> } = {};
  const response = await handlePost(request, cookie);
  if (response.ok && cookie.user) {
    const rows = await sql<{ icon: string | null }>("select settings->>'icon' as icon from user_personalization where user_id=$1", [cookie.user.id]);
    const icon = rows[0]?.icon || "classic";
    if (findNewYearItem(icon)?.slot === "icon") {
      response.cookies.set(ICON_COOKIE, icon, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86400 });
    }
  }
  return response;
}

async function setIcon(userId: string, icon: string) {
  await sql(
    "insert into user_personalization(user_id,settings) values($1,$2::jsonb) on conflict(user_id) do update set settings=user_personalization.settings || jsonb_build_object('icon',$3::text),updated_at=now()",
    [userId, JSON.stringify({ ...DEFAULT_PERSONALIZATION, icon }), icon],
  );
}

async function iconResponse(user: Awaited<ReturnType<typeof currentUser>>) {
  const response = json(await state(user));
  response.cookies.set(ICON_COOKIE, "classic", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86400 });
  return response;
}
