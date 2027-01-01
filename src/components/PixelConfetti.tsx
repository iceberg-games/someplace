"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { api } from "@/lib/client";

const COLORS = ["#ff3b6b", "#ffd23f", "#3fd1ff", "#7dff6b", "#ff6bd6", "#b98cff", "#ff9f3f"];

/** Checks the signed-in user's milestones and celebrates new ones once with pixel confetti. */
export function PixelConfetti() {
  const [labels, setLabels] = useState<string[]>([]);
  const [pieces] = useState(() =>
    Array.from({ length: 70 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.8,
      dur: 2.2 + Math.random() * 1.6,
      color: COLORS[i % COLORS.length],
      size: 6 + Math.floor(Math.random() * 8),
      drift: Math.round((Math.random() - 0.5) * 160),
    })),
  );

  useEffect(() => {
    let cancelled = false;
    const check = () =>
      api("/api/milestones")
        .then((d) => {
          const list: { id: string; label: string }[] = d.milestones ?? [];
          if (cancelled || !list.length) return;
          setLabels(list.map((m) => m.label));
          return api("/api/milestones", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ milestones: list.map((m) => m.id) }),
          });
        })
        .catch(() => {});
    const t = window.setTimeout(check, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (!labels.length) return;
    const t = window.setTimeout(() => setLabels([]), 5200);
    return () => window.clearTimeout(t);
  }, [labels]);

  if (!labels.length) return null;
  return (
    <div className="pixel-confetti" role="status" aria-live="polite">
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: p.left + "%",
            width: p.size,
            height: p.size,
            background: p.color,
            animationDelay: p.delay + "s",
            animationDuration: p.dur + "s",
            ["--drift" as string]: p.drift + "px",
          } as CSSProperties}
        />
      ))}
      <div className="pixel-confetti-banner">
        <strong>🎉 Milestone!</strong>
        {labels.map((l) => <span key={l}>{l}</span>)}
      </div>
    </div>
  );
}
