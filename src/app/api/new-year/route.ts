
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { NEW_YEAR_EVENTS, activeNewYearEvent, findNewYearItem, isNewYearActive } from "@/lib/new-year";
import { ensureNewYearGrants, equippedNewYear } from "@/lib/new-year-server";

export const dynamic = "force-dynamic";

async function state(user: Awaited<ReturnType<typeof currentUser>>) {
  const owned = user
    ? (await sql<{ item_id: string }>("select item_id from new_year_inventory where user_id = $1 order by claimed_at, item_id", [user.id])).map((r) => r.item_id)
    : [];
  const equipped = user ? (await equippedNewYear([user.username]))[user.username.toLowerCase()] ?? {} : {};
  const now = Date.now();
  return { signedIn: Boolean(user), username: user?.username ?? null, owned, equipped, now, activeYear: activeNewYearEvent(now)?.year ?? null };
}

export async function GET() {
  await ensureNewYearGrants();
  return json(await state(await currentUser()));
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to claim New Year cosmetics.", 401);
  await ensureNewYearGrants();
  const body = await request.json().catch(() => null) as { action?: string; itemId?: string; year?: number; slot?: string } | null;
  if (!body || typeof body !== "object") return bad("Choose a New Year item.");

  if (body.action === "claim" || body.action === "claim-all") {
    const item = findNewYearItem(body.itemId);
    const event = body.action === "claim-all"
      ? (typeof body.year === "number" && Object.hasOwn(NEW_YEAR_EVENTS, String(body.year)) ? NEW_YEAR_EVENTS[String(body.year)] : undefined)
      : item ? NEW_YEAR_EVENTS[String(item.year)] : undefined;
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
      const defaults = ["crown", "frame", "badge"].map((art) => event.items.find((i) => i.art === art)).filter((i) => i !== undefined);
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
    if (body.slot !== "avatar" && body.slot !== "frame" && body.slot !== "badge") return bad("Choose a decoration to remove.");
    await sql("delete from new_year_equipped where user_id=$1 and slot=$2", [user.id, body.slot]);
    return json(await state(user));
  }
  return bad("Unknown action.");
}

async function equip(userId: string, slot: string, itemId: string): Promise<boolean> {
  const rows = await sql(
    "insert into new_year_equipped(user_id,slot,item_id) select user_id,$2::text,item_id from new_year_inventory where user_id=$1 and item_id=$3 " +
    "on conflict(user_id,slot) do update set item_id=excluded.item_id returning item_id",
    [userId, slot, itemId],
  );
  return rows.length > 0;
}
