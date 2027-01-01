
import { sql } from "@/lib/db";
import { NEW_YEAR_EVENTS, findNewYearItem, seasonalKey, type NewYearSlot } from "./new-year";

let granting: Promise<void> | null = null;
let granted = false;

// Grant each configured yearly set once. Restarting never replaces choices the owner made later.
export async function ensureNewYearGrants(): Promise<void> {
  if (granted) return;
  granting ??= (async () => {
    let pending = false;
    for (const event of Object.values(NEW_YEAR_EVENTS)) {
      if (event.kind === "birthday") {
        if (Date.now() < Date.parse(event.startsAt)) { pending = true; continue; }
        for (const username of event.autoGrant) {
          await sql(
            "with target as (select id from users where lower(username)=$1 and is_owner=true), " +
            "first_grant as (insert into new_year_auto_grants(user_id,year) select id,$2::int from target on conflict do nothing returning user_id) " +
            "insert into new_year_inventory(user_id,item_id) select f.user_id,x.item from first_grant f cross join unnest($3::text[]) x(item) on conflict do nothing",
            [username, seasonalKey(event), event.items.map(i => i.id)],
          );
        }
        continue;
      }
      for (const username of event.autoGrant) {
        const crown = event.items.find((i) => i.art === "crown") ?? event.items.find((i) => i.slot === "avatar");
        const frame = event.items.find((i) => i.slot === "frame");
        const badge = event.items.find((i) => i.slot === "badge");
        await sql(
          "with target as (select id from users where lower(username) = $1 and is_owner = true), " +
          "first_grant as (insert into new_year_auto_grants(user_id, year) select id, $2::int from target on conflict do nothing returning user_id), " +
          "added as (insert into new_year_inventory(user_id, item_id) select t.id, x.item from target t cross join unnest($3::text[]) as x(item) on conflict do nothing returning user_id) " +
          "insert into new_year_equipped(user_id, slot, item_id) " +
          "select target.id, e.slot, e.item from target cross join (values ('avatar', $4::text), ('frame', $5::text), ('badge', $6::text)) as e(slot, item) " +
          "where exists (select 1 from first_grant) and e.item is not null " +
          "on conflict (user_id, slot) do update set item_id = excluded.item_id",
          [username, event.year, event.items.map((i) => i.id), crown?.id ?? null, frame?.id ?? null, badge?.id ?? null],
        );
      }
    // Grant the expanded collection without changing the owner's current choices.
    if (event.year === 2027) {
      const banner = event.items.find((i) => i.slot === "banner");
      await sql(
        "with target as (select id from users where lower(username)='spof' and is_owner=true), " +
        "first_grant as (insert into new_year_auto_grants(user_id,year) select id,-2027 from target on conflict do nothing returning user_id), " +
        "added as (insert into new_year_inventory(user_id,item_id) select t.id,x.item from target t cross join unnest($1::text[]) x(item) on conflict do nothing returning user_id) " +
        "insert into new_year_equipped(user_id,slot,item_id) select user_id,'banner',$2::text from first_grant on conflict(user_id,slot) do nothing",
        [event.items.filter((i) => i.slot === "banner" || i.slot === "icon").map((i) => i.id), banner!.id],
      );
    }
    }
    granted = !pending;
    if (pending) granting = null;
  })().catch((error) => {
    granting = null;
    throw error;
  });
  await granting;
}

export type EquippedNewYear = Partial<Record<NewYearSlot, string>>;

export async function equippedNewYear(usernames: string[]): Promise<Record<string, EquippedNewYear>> {
  await ensureNewYearGrants();
  if (!usernames.length) return {};
  const rows = await sql<{ username: string; slot: NewYearSlot; item_id: string }>(
    "select lower(u.username) as username, e.slot, e.item_id from new_year_equipped e " +
    "join new_year_inventory i on i.user_id = e.user_id and i.item_id = e.item_id " +
    "join users u on u.id = e.user_id where lower(u.username) = any($1::text[]) and u.is_banned = false",
    [usernames.map((n) => n.toLowerCase())],
  );
  const result: Record<string, EquippedNewYear> = {};
  for (const row of rows) {
    const item = findNewYearItem(row.item_id);
    if (item && item.slot === row.slot) (result[row.username] ??= {})[row.slot] = item.id;
  }
  return result;
}
