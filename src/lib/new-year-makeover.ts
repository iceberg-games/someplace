
"use client";
import { useEffect, useState } from "react";
import { NEW_YEAR_EVENTS, isNewYearActive } from "@/lib/new-year";

// Presentation only: the saved profile and personalization records are never changed.
export const OWNER_NEW_YEAR_MAKEOVERS: Record<string, { username: string; avatar: string; frame: string; badge: string; banner: string }> = {
  "2027": {
    username: "spof",
    avatar: "ny-2027-crown",
    frame: "ny-2027-frame",
    badge: "ny-2027-badge",
    banner: "ny-2027-banner-fireworks",
  },
};

let offset = 0;
let sync: Promise<void> | null = null;
function synchronize() {
  sync ??= fetch("/api/new-year", { credentials: "same-origin", cache: "no-store" })
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d && typeof d.now === "number") offset = d.now - Date.now(); })
    .catch(() => { sync = null; });
  return sync;
}

export function ownerMakeover(username: string | undefined, now: number) {
  if (!username) return undefined;
  for (const [year, makeover] of Object.entries(OWNER_NEW_YEAR_MAKEOVERS)) {
    const event = NEW_YEAR_EVENTS[year];
    if (event && makeover.username === username.toLowerCase() && isNewYearActive(event, now)) return { ...makeover, year: event.year };
  }
  return undefined;
}

export function useOwnerNewYearMakeover(username: string | undefined) {
  const isOwnerProfile = Object.values(OWNER_NEW_YEAR_MAKEOVERS).some(m => m.username === username?.toLowerCase());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!isOwnerProfile) return;
    let live = true;
    const tick = () => { if (live) setNow(Date.now() + offset); };
    tick();
    void synchronize().then(tick);
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [isOwnerProfile]);
  return ownerMakeover(username, now);
}
