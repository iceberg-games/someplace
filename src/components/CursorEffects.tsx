"use client";

import { useEffect } from "react";
import type { CursorEffect } from "@/lib/theme";

const SYMBOLS: Record<Exclude<CursorEffect, "none">, string[]> = {
  sparkles: ["✨", "✦", "✧"],
  stars: ["⭐", "🌟", "★"],
  hearts: ["💜", "💖", "♡"],
  pixels: ["▪", "▫", "◆"],
};

export function CursorEffects({ effect }: { effect: CursorEffect }) {
  useEffect(() => {
    if (effect === "none") return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let last = 0;
    const pool = SYMBOLS[effect];

    const onMove = (event: PointerEvent) => {
      const now = Date.now();
      if (now - last < 75) return;
      last = now;
      const el = document.createElement("span");
      el.className = "cursor-spark";
      el.textContent = pool[Math.floor(Math.random() * pool.length)];
      el.style.left = `${event.clientX}px`;
      el.style.top = `${event.clientY}px`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 650);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [effect]);

  return null;
}
