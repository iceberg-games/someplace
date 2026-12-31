"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { api, applyTheme } from "@/lib/client";
import { themeCss, type ProfileCustomization, type Theme } from "@/lib/theme";
import { InstallAppBanner } from "./InstallAppBanner";
import { Logo } from "./Logo";

type Me = {
  user: { id: string; username: string; displayName: string; isAdmin: boolean; isOwner?: boolean } | null;
  profile?: { applyThemeToApp: boolean; theme: Theme; customization?: ProfileCustomization };
  unreadMessages?: number;
  notificationsCount?: number;
};

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api("/api/me")
      .then((data: Me) => {
        setMe(data);
        if (data.profile?.applyThemeToApp) {
          applyTheme(themeCss(data.profile.theme, data.profile.customization));
        }
      })
      .catch(() => setMe({ user: null }));
  }, [path]);

  const unread = me?.unreadMessages ?? 0;
  const notifs = me?.notificationsCount ?? 0;

  const links = [
    { href: "/home", label: "Home", badge: 0 },
    { href: "/discover", label: "Discover", badge: 0 },
    { href: "/chat", label: "Chat", badge: unread },
    { href: "/notifications", label: "Inbox", badge: notifs },
    { href: "/compose", label: "Post", badge: 0 },
    { href: "/studio", label: "Style", badge: 0 },
    { href: me?.user ? `/u/${me.user.username}` : "/login", label: "You", badge: 0 },
  ];

  const dockLinks = [
    { href: "/home", label: "Home", badge: 0 },
    { href: "/discover", label: "Discover", badge: 0 },
    { href: "/chat", label: "Chat", badge: unread },
    { href: "/notifications", label: "Inbox", badge: notifs },
    { href: "/compose", label: "Post", badge: 0 },
    { href: me?.user ? `/u/${me.user.username}` : "/login", label: "You", badge: 0 },
  ];

  return (
    <div className="shell">
      <header className="top">
        <Link href={me?.user ? "/home" : "/"} aria-label={APP_NAME}>
          <Logo />
        </Link>
        <div className="row">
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
            <strong>Sample accounts</strong>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              nova_sample, reed_sample, june_sample, and kit_sample are demo profiles, not real people.
            </p>
          </div>
        </aside>
      </div>
      <nav className="dock">
        {dockLinks.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
            {item.badge > 0 ? (
              <span className="pill-count" style={{ position: "absolute", top: 2, right: 2, minWidth: 16, height: 16, fontSize: 10 }}>
                {item.badge}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}
