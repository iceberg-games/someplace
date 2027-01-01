import { cookies } from "next/headers";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "./db";
import { activeNewYearEvent, findNewYearItem } from "./new-year";
import { ensureNewYearGrants } from "./new-year-server";
import { currentUser } from "./auth";
import { APP_DESCRIPTION, APP_NAME } from "./brand";
import { ICON_COOKIE, iconAsset, isAppIcon } from "./personalization";

export async function chosenAppIcon(): Promise<string> {
  const event = activeNewYearEvent();
  if (event?.kind === "birthday") return "birthday-" + event.year + "-site";
  if (event) {
    const selected = await readChosenAppIcon();
    const chosen = event.items.find(i => i.slot === "icon" && i.id === selected);
    if (chosen) {
      try {
        await ensureNewYearGrants();
        const user = await currentUser();
        if (user && (await sql("select 1 from new_year_inventory where user_id=$1 and item_id=$2", [user.id, chosen.id])).length) return chosen.id;
      } catch {}
    }
    const fallback = event.items.find(i => i.slot === "icon");
    if (fallback) return fallback.id;
  }
  return savedAppIcon();
}

async function savedAppIcon(): Promise<string> {
  const icon = await readChosenAppIcon();
  const limited = findNewYearItem(icon);
  if (!limited) return icon;
  if (limited.slot !== "icon") return "classic";
  try {
    await ensureNewYearGrants();
    const user = await currentUser();
    if (!user) return "classic";
    const owned = await sql("select 1 from new_year_inventory where user_id=$1 and item_id=$2", [user.id, limited.id]);
    return owned.length ? icon : "classic";
  } catch {
    return "classic";
  }
}

async function readChosenAppIcon(): Promise<string> {
  const jar = await cookies();
  const value = jar.get(ICON_COOKIE)?.value;
  if (isAppIcon(value)) return value;
  // Most requests carry the selected icon cookie. Only signed-in users need a database lookup.
  if (!jar.get("someplace_session")) return "classic";
  try {
    const user = await currentUser();
    if (!user) return "classic";
    const rows = await sql<{ settings: { icon?: string } }>("select settings from user_personalization where user_id = $1", [user.id]);
    const icon = rows[0]?.settings?.icon;
    return isAppIcon(icon) ? icon : "classic";
  } catch {
    return "classic";
  }
}

export function dynamicManifest(icon: string) {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: "/",
    id: "/",
    scope: "/",
    display: "standalone" as const,
    background_color: "#12101c",
    theme_color: "#12101c",
    icons: [
      { src: iconAsset(icon,192), sizes:"192x192", type:"image/png" },
      { src: iconAsset(icon,512), sizes:"512x512", type:"image/png" },
    ],
  };
}

export async function serveAppIcon(size: 32 | 180 | 192 | 512): Promise<Response> {
  const icon = await chosenAppIcon();
  const asset = iconAsset(icon,size);
  const bytes = await readFile(join(process.cwd(),"public",asset.slice(1)));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type":"image/png",
      "cache-control":"private, no-store",
      "vary":"Cookie",
      "x-content-type-options":"nosniff",
    },
  });
}
