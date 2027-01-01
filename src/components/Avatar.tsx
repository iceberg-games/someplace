"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { AvatarOverlayArt } from "./AvatarOverlay";
import { useOwnerNewYearMakeover } from "@/lib/new-year-makeover";
import { NewYearArt } from "./NewYearArt";
import { sanitizeAvatarOverlay, type AvatarOverlay } from "@/lib/avatar-overlays";

type Decoration = { username: string; avatarId: string | null; frame: string; overlay?: string; tester: boolean; isTester: boolean; online?: boolean; newYear?: { avatar?: string; frame?: string; badge?: string } };
const cache = new Map<string, { value: Decoration | null; at: number }>();
const pending = new Map<string, ((d: Decoration | null) => void)[]>();
let timer: number | null = null;
let generation = 0;

async function flush() {
  timer = null;
  const batch = new Map(pending);
  pending.clear();
  const names = [...batch.keys()];
  const gen = generation;
  for (let i = 0; i < names.length; i += 60) {
    const chunk = names.slice(i, i + 60);
    try {
      const res = await fetch("/api/avatar-decorations?users=" + encodeURIComponent(chunk.join(",")), { credentials: "same-origin" });
      if (!res.ok) throw new Error("Avatar decorations unavailable");
      const data = await res.json() as { decorations: Decoration[] };
      for (const name of chunk) {
        const value = data.decorations.find((d) => d.username.toLowerCase() === name) ?? null;
        if (gen === generation) cache.set(name, { value, at: Date.now() });
        batch.get(name)?.forEach((cb) => cb(value));
      }
    } catch {
      for (const name of chunk) batch.get(name)?.forEach((cb) => cb(cache.get(name)?.value ?? null));
    }
  }
}

function lookup(name: string, cb: (d: Decoration | null) => void) {
  const list = pending.get(name) ?? [];
  list.push(cb);
  pending.set(name, list);
  if (timer === null) timer = window.setTimeout(() => void flush(), 10);
}

export function refreshAvatars() {
  generation++;
  cache.clear();
  window.dispatchEvent(new Event("someplace-avatars"));
}

export function Avatar({
  src,
  size = 44,
  frame,
  tester,
  username,
  large = false,
  radius,
  preview = false,
  overlay,
  profileMakeover = false,
}: {
  profileMakeover?: boolean;
  overlay?: AvatarOverlay;
  src?: string | null;
  size?: number;
  frame?: string | null;
  tester?: boolean;
  username?: string | null;
  large?: boolean;
  radius?: number;
  preview?: boolean;
}) {
  const key = (username ?? "").toLowerCase();
  const [loaded, setLoaded] = useState<{ key: string; data: Decoration | null }>(() => ({
    key,
    data: cache.get(key)?.value ?? null,
  }));

  useEffect(() => {
    if (!key) return;
    let active = true;
    const load = (force = false) => {
      const hit = cache.get(key);
      if (hit) setLoaded({ key, data: hit.value });
      if (!force && hit && Date.now() - hit.at < 10000) return;
      lookup(key, (data) => {
        if (active) setLoaded({ key, data });
      });
    };
    load();
    const refresh = () => load(true);
    const focus = () => load(false);
    window.addEventListener("someplace-avatars", refresh);
    window.addEventListener("focus", focus);
    const interval = window.setInterval(focus, 20000);
    return () => {
      active = false;
      window.removeEventListener("someplace-avatars", refresh);
      window.removeEventListener("focus", focus);
      window.clearInterval(interval);
    };
  }, [key]);

  const loadedData = loaded.key === key ? loaded.data : null;
  const makeover = useOwnerNewYearMakeover(profileMakeover ? key : undefined);
  const data = loadedData && makeover ? { ...loadedData, newYear: { ...loadedData.newYear, avatar: makeover.avatar } } : loadedData;
  const px = large ? 84 : size;
  const chosen = frame ?? data?.frame ?? (key === "spof" ? "owner" : "none");
  const safeFrame = chosen === "owner" && key !== "spof" ? "none" : chosen || "none";
  const hasSash = tester ?? Boolean(data?.tester);
  const chosenDecoration = sanitizeAvatarOverlay(overlay ?? data?.overlay);
  const decoration = chosenDecoration === "owner-rainbow" && key !== "spof" ? "none" : chosenDecoration;
  const isTester = Boolean(data?.isTester ?? data?.tester);
  const image = preview ? src : data ? (data.avatarId ? "/api/media/" + data.avatarId : null) : src;
  const sashSize = px <= 36 ? "xs" : px <= 48 ? "sm" : "lg";
  const style = {
    width: px,
    height: px,
    ["--avatar-size" as string]: px + "px",
    borderRadius: radius ?? (large ? 20 : 14),
  } as CSSProperties;

  return (
    <span
      className={"avatar-deco frame-" + safeFrame + (hasSash ? " has-sash" : "") + (decoration !== "none" ? " has-overlay overlay-equipped-" + decoration : "")}
      style={style}
      data-avatar={key || undefined}
      data-sash={hasSash ? sashSize : undefined}
      title={hasSash ? "TESTERS" : undefined}
      data-role={isTester ? "tester" : undefined}
    >
      {image ? (
        <img className={large ? "avatar-lg" : "avatar"} src={image} alt="" style={{ width: "100%", height: "100%", borderRadius: "inherit" }} />
      ) : (
        <span className={(large ? "avatar-lg " : "avatar ") + "avatar-default"} aria-label="Default avatar" role="img">
          <svg viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges">
            <rect width="16" height="16" fill="#7b3fd1" />
            <rect x="5" y="3" width="6" height="2" fill="#fff8ec" />
            <rect x="4" y="5" width="8" height="4" fill="#fff8ec" />
            <rect x="5" y="9" width="6" height="1" fill="#fff8ec" />
            <rect x="5" y="11" width="6" height="1" fill="#fff8ec" />
            <rect x="3" y="12" width="10" height="4" fill="#fff8ec" />
          </svg>
        </span>
      )}
      {hasSash ? (
        <span className="tester-sash" aria-label="TESTERS">
          <span>TESTERS</span>
        </span>
      ) : null}
      {!preview && data?.online ? <span className="online-dot" title="Online now" aria-label="Online now" /> : null}
      {!(!preview && data?.newYear?.avatar) ? <AvatarOverlayArt overlay={decoration} /> : null}
      {!preview && data?.newYear?.avatar ? <span className="ny-avatar-overlay"><NewYearArt item={data.newYear.avatar} /></span> : null}
      {safeFrame === "owner" ? <span className="owner-crown" aria-hidden="true">♛</span> : null}
    </span>
  );
}
