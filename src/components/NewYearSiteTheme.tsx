
"use client";
import { useEffect, useState } from "react";
import { activeNewYearEvent } from "@/lib/new-year";
import { applyIconLinks, getMyPersonalization } from "@/lib/personal-client";

let serverOffset = 0;
let syncPromise: Promise<void> | null = null;

export function siteNow() {
  return Date.now() + serverOffset;
}

export function useNewYearSite() {
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const tick = () => { if (live) setYear(activeNewYearEvent(siteNow())?.year ?? null); };
    tick();
    syncPromise ??= fetch("/api/new-year", { credentials: "same-origin", cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d && typeof d.now === "number") serverOffset = d.now - Date.now(); })
      .catch(() => { syncPromise = null; });
    void syncPromise.then(tick);
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return year;
}

export function displayNewYearIcon(icon: string): string {
  const event = typeof window === "undefined" ? undefined : activeNewYearEvent(siteNow());
  if (!event) return icon;
  if (event.kind === "birthday") return "birthday-" + event.year + "-site";
  const selected = event.items.find(i => i.slot === "icon" && i.id === icon);
  return selected?.id ?? event.items.find(i => i.slot === "icon")?.id ?? icon;
}

function applySiteEvent() {
  const root = document.documentElement;
  const event = activeNewYearEvent(siteNow());
  if (event) root.dataset.newYearSite = String(event.year);
  else delete root.dataset.newYearSite;
  if (event?.kind === "birthday") root.dataset.birthdaySite = "true";
  else delete root.dataset.birthdaySite;
}

export function NewYearSiteTheme() {
  const year = useNewYearSite();
  useEffect(() => { applySiteEvent(); }, [year]);

  useEffect(() => {
    let last = activeNewYearEvent(siteNow())?.year ?? null;
    const timer = window.setInterval(() => {
      applySiteEvent();
      const current = activeNewYearEvent(siteNow())?.year ?? null;
      if (current !== last) {
        last = current;
        void getMyPersonalization(true).then(d => applyIconLinks(d.settings.icon)).catch(() => applyIconLinks("classic"));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}

export function NewYearSiteNote() {
  const year = useNewYearSite();
  if (!year) return null;
  const event = activeNewYearEvent(siteNow());
  if (event?.kind === "birthday") return <p className="notice ny-site-note" role="note">🎂 Today celebrates the founder’s birthday! The birthday site theme ends Jan 10, and your saved site theme will return automatically. You can still customize your profile.</p>;
  return <p className="notice ny-site-note" role="note">🎉 New Year {year} week! The Someplace site theme and app icons are in New Year mode until Jan 8. Your saved site theme will return automatically. You can still customize your profile.</p>;
}
