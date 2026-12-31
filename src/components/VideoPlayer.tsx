"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoPlayer({
  src,
  poster,
  postId,
  resumeSec = 0,
  theater = false,
  onToggleTheater,
}: {
  src: string;
  poster?: string | null;
  postId?: string;
  resumeSec?: number;
  theater?: boolean;
  onToggleTheater?: () => void;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const resumedRef = useRef(false);
  const lastSavedRef = useRef(0);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      const v = ref.current;
      if (!v) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") {
        e.preventDefault();
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      } else if (k === "m") {
        v.muted = !v.muted;
      } else if (k === "f") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else v.requestFullscreen?.().catch(() => {});
      } else if (k === "t" && onToggleTheater) {
        onToggleTheater();
      } else if (k === "j" || e.key === "ArrowLeft") {
        v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (k === "l" || e.key === "ArrowRight") {
        v.currentTime = Math.min(v.duration || v.currentTime + 10, v.currentTime + 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onToggleTheater]);

  const saveProgress = (force = false) => {
    const v = ref.current;
    if (!v || !postId) return;
    const now = Date.now();
    if (!force && now - lastSavedRef.current < 5000) return;
    lastSavedRef.current = now;
    api("/api/history", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        postId,
        progressSec: Math.floor(v.currentTime || 0),
        durationSec: Math.floor(v.duration || 0),
      }),
    }).catch(() => {});
  };

  return (
    <div className={`player-shell${theater ? " theater" : ""}`}>
      <video
        ref={ref}
        src={src}
        poster={poster || undefined}
        controls
        playsInline
        loop={loop}
        style={{ width: "100%", display: "block", borderRadius: 0 }}
        onLoadedMetadata={() => {
          const v = ref.current;
          if (!v || resumedRef.current) return;
          if (resumeSec > 3 && (!v.duration || resumeSec < v.duration - 5)) {
            v.currentTime = resumeSec;
            resumedRef.current = true;
          }
        }}
        onTimeUpdate={() => saveProgress(false)}
        onPause={() => saveProgress(true)}
        onEnded={() => saveProgress(true)}
      />
      <div className="player-bar">
        <div className="row" style={{ gap: 6 }}>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              if (ref.current) ref.current.currentTime = Math.max(0, ref.current.currentTime - 10);
            }}
          >
            -10s
          </button>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              if (ref.current) ref.current.currentTime = Math.min(ref.current.duration || ref.current.currentTime + 10, ref.current.currentTime + 10);
            }}
          >
            +10s
          </button>
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            style={{ width: "auto", padding: "6px 10px", fontSize: 13 }}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>{s}x</option>
            ))}
          </select>
          <button
            className={`btn sm${loop ? " primary" : ""}`}
            type="button"
            onClick={() => setLoop((l) => !l)}
          >
            {loop ? "Loop: On" : "Loop"}
          </button>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {onToggleTheater ? (
            <button className={`btn sm${theater ? " primary" : ""}`} type="button" onClick={onToggleTheater}>
              {theater ? "Default view" : "Theater"}
            </button>
          ) : null}
          <button className="btn sm" type="button" onClick={() => setShowShortcuts((s) => !s)}>
            Keys
          </button>
        </div>
      </div>
      {showShortcuts ? (
        <div style={{ padding: "8px 12px", fontSize: 12, borderTop: "1px solid var(--border)" }} className="muted">
          Shortcuts: Space/K play-pause · J/L or ←/→ seek ±10s · M mute · F fullscreen · T theater
        </div>
      ) : null}
    </div>
  );
}
