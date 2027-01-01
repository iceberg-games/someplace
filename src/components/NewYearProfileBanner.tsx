
"use client";
import { useEffect, useState, type ReactNode } from "react";
import { findNewYearItem } from "@/lib/new-year";
import { NewYearScene } from "./NewYearScene";
import { useOwnerNewYearMakeover } from "@/lib/new-year-makeover";

export function NewYearProfileBanner({ username, children }: { username: string; children: ReactNode }) {
  const [data, setData] = useState<{ username: string; banner?: string }>({ username });
  useEffect(() => {
    let live = true;
    const load = () => fetch("/api/avatar-decorations?users=" + encodeURIComponent(username), { credentials: "same-origin" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (live && d) setData({ username, banner: d.decorations?.[0]?.newYear?.banner }); })
      .catch(() => {});
    load();
    window.addEventListener("someplace-avatars", load);
    return () => { live = false; window.removeEventListener("someplace-avatars", load); };
  }, [username]);
  const makeover = useOwnerNewYearMakeover(username);
  const item = makeover ? findNewYearItem(makeover.banner) : data.username === username ? findNewYearItem(data.banner) : undefined;
  if (item?.slot === "banner") return <div className="ny-profile-banner"><NewYearScene item={item} /></div>;
  return <>{children}</>;
}
