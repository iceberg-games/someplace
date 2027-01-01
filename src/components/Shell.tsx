"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { api, applyTheme } from "@/lib/client";
import { CURATED_STYLES, themeCss, type ProfileCustomization, type Theme } from "@/lib/theme";
import { InstallAppBanner } from "./InstallAppBanner";
import { Logo } from "./Logo";
import { useNewYearSite } from "./NewYearSiteTheme";

type Me = {
  user: { id: string; username: string; displayName: string; isAdmin: boolean; isOwner?: boolean } | null;
  profile?: { applyThemeToApp: boolean; theme: Theme; customization?: ProfileCustomization; visitStreak?: number };
  unreadMessages?: number;
  notificationsCount?: number;
};

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const newYearSite = useNewYearSite();
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<"dark" | "light" | "auto">("dark");

  useEffect(() => {
    const savedMode = (typeof window !== "undefined" ? localStorage.getItem("someplace_mode") : null) as
      | "dark"
      | "light"
      | "auto"
      | null;
    if (savedMode === "dark" || savedMode === "light" || savedMode === "auto") setMode(savedMode);

    api("/api/me")
      .then((data: Me) => {
        setMe(data);
        if (data.profile?.applyThemeToApp) {
          applyTheme(themeCss(data.profile.theme, data.profile.customization));
          if (!path.startsWith("/u/")) {
            if (data.user?.isOwner && data.user.username.toLowerCase() === "spof" && data.profile.theme.id === "owner-rainbow") {
              document.documentElement.dataset.ownerRainbow = "true";
            } else {
              delete document.documentElement.dataset.ownerRainbow;
            }
          }
          document.documentElement.dataset.btnStyle = data.profile.customization?.buttonStyle ?? "pill";
        } else if (savedMode === "light" || (savedMode === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches)) {
          applyTheme(themeCss(CURATED_STYLES[1], data.profile?.customization));
        }
      })
      .catch(() => setMe({ user: null }));
  }, [path]);

  const cycleMode = () => {
    if (newYearSite) return;
    const next = mode === "dark" ? "light" : mode === "light" ? "auto" : "dark";
    setMode(next);
    if (typeof window !== "undefined") localStorage.setItem("someplace_mode", next);
    const wantsLight = next === "light" || (next === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches);
    const baseTheme = wantsLight ? CURATED_STYLES[1] : CURATED_STYLES[0];
    applyTheme(themeCss(baseTheme, me?.profile?.customization));
  };

  const unread = me?.unreadMessages ?? 0;
  const notifs = me?.notificationsCount ?? 0;

  const links = [
    { href: "/home", label: "Home", badge: 0 },
    { href: "/shorts", label: "Shorts", badge: 0 },
    { href: "/discover", label: "Search", badge: 0 },
    { href: "/playlists", label: "Playlists", badge: 0 },
    { href: "/saved", label: "Saved", badge: 0 },
    { href: "/leaderboard", label: "Top Creators", badge: 0 },
    { href: "/chat", label: "Chat", badge: unread },
    { href: "/notifications", label: "Inbox", badge: notifs },
    { href: "/compose", label: "Upload", badge: 0 },
    { href: "/create", label: "Create", badge: 0 },
    { href: "/studio", label: "Style", badge: 0 },
    { href: "/analytics", label: "Analytics", badge: 0 },
    { href: "/settings", label: "Settings", badge: 0 },
    { href: me?.user ? `/u/${me.user.username}` : "/login", label: "Channel", badge: 0 },
  ];

  const dockLinks = [
    { href: "/home", label: "Home", badge: 0 },
    { href: "/shorts", label: "Shorts", badge: 0 },
    { href: "/discover", label: "Search", badge: 0 },
    { href: "/compose", label: "Upload", badge: 0 },
    { href: "/notifications", label: "Inbox", badge: notifs },
    { href: me?.user ? `/u/${me.user.username}` : "/login", label: "You", badge: 0 },
  ];

  return (
    <div className="shell">
      <header className="top">
        <Link href={me?.user ? "/home" : "/"} aria-label={APP_NAME}>
          <Logo />
        </Link>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" type="button" onClick={cycleMode} disabled={Boolean(newYearSite)} aria-label={newYearSite ? "New Year site theme until Jan 8" : "Switch Dark / Light / Auto mode"} title={newYearSite ? "New Year site theme until Jan 8" : "Switch Dark / Light / Auto mode"}>
            {newYearSite ? "🎆" : mode === "dark" ? "🌙" : mode === "light" ? "☀️" : "🌓"}
          </button>
          {me?.user ? (
            <>
              <Link className="btn sm" href="/studio">Style</Link>
              {me.user.isAdmin ? <Link className="btn sm" href="/admin">Admin</Link> : null}
              <button
                className="btn sm"
                type="button"
                onClick={async () => {
                  await api("/api/auth/logout", { method: "POST" });
                  window.location.href = "/";
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <Link className="btn primary" href="/login">Log in</Link>
          )}
        </div>
      </header>
      <div className="wrap layout">
        <nav className="rail">
          {links.map((item) => (
            <Link key={item.href} href={item.href}>
              <span>{item.label}</span>
              {item.badge > 0 ? <span className="pill-count">{item.badge}</span> : null}
            </Link>
          ))}
          <Link href="/standards"><span>Standards</span></Link>
        </nav>
        <main>{children}</main>
        <aside className="rail">
          <InstallAppBanner />
          {me?.user && (me.profile?.visitStreak ?? 0) > 0 ? (
            <div className="card stack">
              <strong>🔥 {me.profile?.visitStreak}-day streak</strong>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Keep visiting and uploading to earn channel badges!
              </p>
            </div>
          ) : null}
          {me?.user ? (
            <div className="card stack">
              <strong>Invite friends</strong>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Share your invite link so friends get credited to you when they join.
              </p>
              <button
                className="btn sm"
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/signup?invite=${encodeURIComponent(me.user!.username)}`;
                  navigator.clipboard?.writeText(url);
                }}
              >
                Copy invite link
              </button>
            </div>
          ) : null}
          <div className="card stack">
            <strong>{APP_NAME}</strong>
            <p className="muted" style={{ fontSize: 14, margin: 0 }}>
              Upload videos, Shorts, GIFs, audio, and 3D models. Customize everything.
            </p>
          </div>
        </aside>
      </div>
      <nav className="dock">
        {dockLinks.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
            {item.badge > 0 ? (
              <span className="pill-count" style={{ position: "absolute", top: 2, right: 4, minWidth: 16, height: 16, fontSize: 10 }}>
                {item.badge}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}
