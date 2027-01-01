
"use client";
import { getMyPersonalization, broadcastPersonalization, applyIconLinks } from "./personal-client";
export type NewYearState = {
  signedIn: boolean;
  username: string | null;
  owned: string[];
  equipped: Partial<Record<"avatar" | "frame" | "badge" | "banner" | "icon", string>>;
  now: number;
  activeYear: number | null;
};

export async function newYearRequest(body?: Record<string, unknown>): Promise<NewYearState> {
  const r = await fetch("/api/new-year", body
    ? { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    : { credentials: "same-origin", cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Couldn't load New Year cosmetics. Please try again.");
  if (body) {
    window.dispatchEvent(new CustomEvent("someplace-new-year", { detail: d }));
    window.dispatchEvent(new Event("someplace-avatars"));
    if (body.action) {
      void getMyPersonalization(true).then((mine) => { broadcastPersonalization(mine); applyIconLinks(mine.settings.icon); }).catch(() => {});
    }
  }
  return d as NewYearState;
}
