"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { api, applyTheme } from "@/lib/client";
import { themeCss, type Theme } from "@/lib/theme";
import { Logo } from "./Logo";

type Me = {
  user: { username: string; displayName: string; isAdmin: boolean } | null;
  profile?: { applyThemeToApp: boolean; theme: Theme };
};

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api("/api/me").then((data: Me) => {
      setMe(data);
      if (data.profile?.applyThemeToApp) applyTheme(themeCss(data.profile.theme));
    }).catch(() => setMe({ user: null }));
  }, [path]);

  const links = [
    ["/home", "Home"],
    ["/discover", "Discover"],
    ["/compose", "Post"],
    ["/studio", "Style"],
    [me?.user ? `/u/${me.user.username}` : "/login", "You"],
  ] as const;

  return (
    <div className="shell">
      <header className="top">
        <Link href={me?.user ? "/home" : "/"} aria-label={APP_NAME}>
          <Logo />
        </Link>
        <div className="row">
          {me?.user ? (
            <>
              {me.user.isAdmin ? <Link href="/admin">Admin</Link> : null}
              <button
                className="btn"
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
          {links.map(([href, label]) => (
            <Link key={href} href={href}>{label}</Link>
          ))}
          <Link href="/standards">Standards</Link>
        </nav>
        <main>{children}</main>
        <aside className="rail">
          <div className="card stack">
            <strong>Sample accounts</strong>
            <p className="muted">nova_sample, reed_sample, june_sample, and kit_sample are demo profiles, not real people.</p>
          </div>
        </aside>
      </div>
      <nav className="dock">
        {links.map(([href, label]) => (
          <Link key={href} href={href}>{label}</Link>
        ))}
      </nav>
    </div>
  );
}
