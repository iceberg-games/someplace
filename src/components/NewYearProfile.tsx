
"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { findNewYearItem } from "@/lib/new-year";
import { NewYearArt } from "./NewYearArt";
import { useOwnerNewYearMakeover } from "@/lib/new-year-makeover";

export function NewYearProfile({ username, isMe, children }: { username: string; isMe: boolean; children: ReactNode }) {
  const [data, setData] = useState<{ username: string; frame?: string; badge?: string }>({ username });
  const [showLink, setShowLink] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => {
      fetch("/api/avatar-decorations?users=" + encodeURIComponent(username), { credentials: "same-origin" })
        .then((r) => r.ok ? r.json() : null)
        .then((d) => {
          if (!live || !d) return;
          const row = d.decorations?.[0];
          setData({ username, frame: row?.newYear?.frame, badge: row?.newYear?.badge });
        }).catch(() => {});
    };
    load();
    setShowLink(isMe || false);
    window.addEventListener("someplace-avatars", load);
    return () => { live = false; window.removeEventListener("someplace-avatars", load); };
  }, [username, isMe]);
  const makeover = useOwnerNewYearMakeover(username);
  const frame = makeover ? findNewYearItem(makeover.frame) : data.username === username ? findNewYearItem(data.frame) : undefined;
  const badge = makeover ? findNewYearItem(makeover.badge) : data.username === username ? findNewYearItem(data.badge) : undefined;
  return (
    <div className={frame ? "ny-profile-frame" : "ny-profile-plain"} data-profile-frame={frame?.id}>
      {frame || badge || showLink ? (
        <div className="ny-profile-top">
          {frame ? <span className="ny-frame-label">✦ {frame.label} ✦</span> : null}
          {badge ? <span className="ny-badge" data-new-year-badge={badge.id}><span className="ny-badge-icon"><NewYearArt item={badge} /></span>{badge.label}</span> : null}
          {isMe ? <Link className="ny-profile-link" href="/new-year">🎉 Event collection</Link> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}
