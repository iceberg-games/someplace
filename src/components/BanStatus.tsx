"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BAN_MASCOT } from "./ban-mascot";

type Ban = { reason: string; avatar: string | null };
type Ctx = CanvasRenderingContext2D;

const W = 120;
const H = 134;
const LOOP = 7200;
const BG = "#18142C";
const INK = "#141024";
const RED = "#F02D4B";
const DARK_RED = "#A81235";
const BRIGHT = "#FF5C70";

const FONT: Record<string, string[]> = {
  B: ["11110", "11011", "11011", "11110", "11011", "11011", "11110"],
  A: ["01110", "11011", "11011", "11111", "11011", "11011", "11011"],
  N: ["11001", "11001", "11101", "11111", "11011", "11011", "11011"],
  E: ["11111", "11000", "11000", "11110", "11000", "11000", "11111"],
  D: ["11110", "11011", "11011", "11011", "11011", "11011", "11110"],
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

function defaultAvatar(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const c = canvas.getContext("2d")!;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const sum = x + y;
      rect(c, x, y, 1, 1, sum < 20 ? "#FF4FA3" : sum < 43 ? "#7B3FD1" : "#2EC7FF");
    }
  }
  const pixels = [[5,3,6,2],[4,5,8,4],[5,9,6,1],[5,11,6,1],[3,12,10,4]];
  for (const [x,y,w,h] of pixels) rect(c, x * 2, y * 2, w * 2, h * 2, "#FFF8EC");
  return canvas;
}

function mascot(c: Ctx, x: number, y: number) {
  c.fillStyle = INK;
  for (const [px, py, w, h, color] of BAN_MASCOT) {
    c.fillStyle = color;
    c.fillRect(Math.round(x) + px, Math.round(y) + py, w, h);
  }
}

/** Draw a steel sword. Angle 0 points up; positive angles turn clockwise. */
function sword(c: Ctx, x: number, y: number, angle: number) {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const px = Math.cos(angle);
  const py = Math.sin(angle);
  const along = (distance: number, side: number, color: string, size = 1) => {
    rect(c, x + dx * distance + px * side - Math.floor(size / 2), y + dy * distance + py * side - Math.floor(size / 2), size, size, color);
  };
  for (let i = 3; i <= 27; i++) {
    const width = i > 24 ? 0 : i > 22 ? 1 : 2;
    for (let side = -width - 1; side <= width + 1; side++) along(i, side, INK, 2);
  }
  along(28, 0, INK, 2);
  for (let i = 3; i <= 27; i++) {
    if (i >= 26) {
      along(i, 0, "#FFFFFF");
    } else if (i >= 23) {
      along(i, 0, "#E7EEF9");
      along(i, 1, "#8795B5");
    } else {
      along(i, -1, "#FFFFFF");
      along(i, 0, "#D5E0F0");
      along(i, 1, "#8795B5");
    }
  }
  for (let side = -5; side <= 5; side++) {
    along(3, side, "#FFD23F");
    along(2, side, "#C78025");
  }
  for (let i = -4; i < 2; i++) {
    along(i, 0, "#B65CFF", 2);
  }
  along(-5, 0, "#FFD23F", 2);
}

const AV_X = 67;
const AV_Y = 34;
const AV = 32;

function drawAvatar(c: Ctx, avatar: HTMLCanvasElement, cut: number) {
  // Fixed pixel chunks on either side of a diagonal slash.
  for (let y = -1; y <= AV; y++) {
    for (let x = -1; x <= AV; x++) {
      const lower = y >= Math.round((x * 0.8) + 3);
      const dx = lower ? Math.round(cut * -2) : Math.round(cut * 4);
      const dy = lower ? Math.round(cut * 2) : Math.round(cut * -2);
      const sx = AV_X + x + dx;
      const sy = AV_Y + y + dy;
      if (x === -1 || y === -1 || x === AV || y === AV) {
        rect(c, sx, sy, 1, 1, "#FFF8EC");
      } else {
        c.drawImage(avatar, x, y, 1, 1, sx, sy, 1, 1);
      }
    }
  }
}

const LETTERS: { x: number; y: number; col: number; row: number }[] = [];
"BANNED".split("").forEach((letter, index) => {
  FONT[letter].forEach((line, row) => {
    line.split("").forEach((bit, col) => {
      if (bit === "1") {
        for (let yy = 0; yy < 3; yy++) {
          for (let xx = 0; xx < 3; xx++) {
            const x = 7 + (index * 18) + col * 3 + xx;
            const y = 98 + row * 3 + yy;
            LETTERS.push({ x, y, col: x, row: row * 3 + yy });
          }
        }
      }
    });
  });
});

function draw(c: Ctx, avatar: HTMLCanvasElement, elapsed: number) {
  const t = Math.floor(elapsed / 60) * 60 % LOOP;
  c.imageSmoothingEnabled = false;
  rect(c, 0, 0, W, H, BG);

  const stars = [[7,8,"#B65CFF"],[111,9,"#2EC7FF"],[12,78,"#FFD23F"],[112,77,"#4CE07A"],[57,5,"#FF4FA3"],[3,42,"#2EC7FF"]] as const;
  for (const [x,y,color] of stars) {
    rect(c, x, y, 1, 3, color);
    rect(c, x - 1, y + 1, 3, 1, color);
  }
  rect(c, 3, 73, 114, 1, "#393052");
  rect(c, 8, 74, 102, 1, "#29213F");

  const hit = t >= 1850;
  const split = hit ? clamp((t - 1850) / 450) : 0;
  drawAvatar(c, avatar, split);

  let mx = 9;
  let my = 43;
  let hx = 33;
  let hy = 56;
  let angle = 0.15;

  if (t < 650) {
    my += Math.floor(t / 300) % 2;
  } else if (t < 1350) {
    const p = clamp((t - 650) / 700);
    mx = 9 + Math.round(p * 3);
    my = 43 - Math.round(p * 10);
    hx = lerp(33, 37, p);
    hy = lerp(56, 37, p);
    angle = lerp(0.15, -0.12, p);
  } else if (t < 1650) {
    const p = clamp((t - 1350) / 300);
    mx = lerp(12, 35, p);
    my = lerp(33, 15, p);
    hx = lerp(37, 80, p);
    hy = lerp(37, 10, p);
    angle = lerp(-0.12, Math.PI, p);
  } else if (t < 1850) {
    const p = clamp((t - 1650) / 200);
    mx = lerp(35, 39, p);
    my = lerp(15, 23, p);
    hx = 80;
    hy = lerp(10, 24, p);
    angle = Math.PI;
  } else if (t < 2700) {
    mx = 39;
    my = 23;
    hx = 80;
    hy = 24;
    angle = Math.PI;
  } else if (t < 3250) {
    const p = clamp((t - 2700) / 550);
    mx = lerp(39, 9, p);
    my = lerp(23, 43, p);
    hx = lerp(80, 33, p);
    hy = lerp(24, 56, p);
    angle = lerp(Math.PI, 0.15, p);
  } else {
    my = 43 + (Math.floor(t / 400) % 2);
  }

  // Mascot is drawn before the sword so the raised blade stays visible.
  mascot(c, mx, my);
  const shoulderX = mx + 21;
  const shoulderY = my + 13;
  const steps = Math.max(Math.abs(hx - shoulderX), Math.abs(hy - shoulderY), 1);
  for (let i = 0; i <= steps; i++) {
    rect(c, lerp(shoulderX, hx, i / steps) - 1, lerp(shoulderY, hy, i / steps) - 1, 3, 3, INK);
  }
  for (let i = 0; i <= steps; i++) {
    rect(c, lerp(shoulderX, hx, i / steps), lerp(shoulderY, hy, i / steps), 1, 1, "#FFD23F");
  }
  sword(c, Math.round(hx), Math.round(hy), angle);
  rect(c, hx - 1, hy - 1, 2, 2, "#FFD23F");

  if (!hit) return;
  const since = t - 1850;
  const cutLength = clamp(since / 150 + 0.25) * AV;
  for (let x = 0; x < cutLength; x++) {
    const y = Math.round(x * 0.8) + 3;
    rect(c, AV_X + x, AV_Y + y - 1, 1, 3, INK);
    rect(c, AV_X + x, AV_Y + y, 1, 2, x % 4 === 0 ? BRIGHT : RED);
  }

  if (since < 700) {
    const p = since / 700;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = 82 + Math.cos(a) * (4 + p * 29);
      const y = 49 + Math.sin(a) * (4 + p * 20) + p * p * 12;
      rect(c, x, y, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2, i % 2 ? DARK_RED : RED);
    }
    if (since < 180) {
      for (let i = -5; i <= 5; i++) {
        rect(c, 80 + i, 48, 1, 1, "#FFFFFF");
        rect(c, 80, 48 + i, 1, 1, "#FFFFFF");
      }
    }
  }

  // Chunky drips running down the cut avatar.
  const drips = [[5, 12],[12, 19],[20, 11],[27, 16]];
  drips.forEach(([x, length], index) => {
    const start = AV_Y + Math.round(x * 0.8) + 4;
    const grown = Math.round(length * clamp((since - index * 120) / 1000));
    if (grown > 0) {
      rect(c, AV_X + x - 2, start, 3, grown, DARK_RED);
      rect(c, AV_X + x - 2, start, 2, grown, RED);
      rect(c, AV_X + x - 3, start + grown - 1, 4, 2, RED);
      rect(c, AV_X + x - 2, start + grown - 1, 1, 1, BRIGHT);
    }
    if (since > 500) {
      for (let k = 0; k < 2; k++) {
        const fall = ((since - 500 + k * 430 + index * 170) % 860) / 860;
        const y = start + grown + fall * (94 - start - grown);
        if (y < 96 && (since < 2400 || k === 0)) {
          rect(c, AV_X + x - 2, y, 2, 3, RED);
          rect(c, AV_X + x - 2, y, 1, 1, BRIGHT);
        }
      }
    }
  });

  // Falling drops assemble into the only title, from left to right and top to bottom.
  const columnState = new Map<number, number>();
  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      const color = p.row === 0 ? BRIGHT : p.row >= 19 ? DARK_RED : RED;
      rect(c, p.x, p.y + 1, 1, 1, INK);
      rect(c, p.x + 1, p.y, 1, 1, INK);
      rect(c, p.x, p.y, 1, 1, color);
      columnState.set(p.x, p.y);
    } else if (since > arrival - 550) {
      const progress = clamp((since - (arrival - 550)) / 550);
      if (p.x % 3 === 1 && p.row % 3 === 0) {
        const x = lerp(AV_X + 14 + ((p.x % 7) - 3), p.x, progress);
        const y = lerp(68, p.y, progress * progress);
        rect(c, x, y, 2, 3, RED);
      }
    }
  }
  // Redraw letter interiors after shadows so neighboring pixels remain bright.
  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      rect(c, p.x, p.y, 1, 1, p.row === 0 ? BRIGHT : p.row >= 19 ? DARK_RED : RED);
    }
  }

  // Small sticky drips beneath the assembled letters.
  [7,10,31,43,58,73,76,88,103].forEach((x, i) => {
    const p = clamp((since - 1900 - i * 60) / 1200);
    const length = Math.round(p * (3 + ((i * 5) % 7)));
    if (length > 0) {
      rect(c, x, 119, 2, length, DARK_RED);
      rect(c, x, 119, 1, Math.max(1, length - 1), RED);
      rect(c, x, 119 + length, 2, 1, RED);
    }
  });
}

function BanDialog({ ban, onSignedOut }: { ban: Ban; onSignedOut: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = canvas.getContext("2d");
    if (!c) return;
    let avatar = defaultAvatar();
    let active = true;
    let frame = 0;
    const start = performance.now();
    if (ban.avatar) {
      const img = new Image();
      img.onload = () => {
        if (!active || !img.naturalWidth || !img.naturalHeight) return;
        const small = document.createElement("canvas");
        small.width = AV;
        small.height = AV;
        const sc = small.getContext("2d");
        if (!sc) return;
        sc.imageSmoothingEnabled = false;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        sc.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AV, AV);
        avatar = small;
      };
      img.src = ban.avatar;
    }
    let last = -1;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const step = Math.floor(elapsed / 60);
      if (step !== last) {
        draw(c, avatar, elapsed);
        last = step;
      }
      frame = window.requestAnimationFrame(tick);
    };
    draw(c, avatar, 0);
    frame = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, [ban.avatar]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const changed: { element: HTMLElement; inert: boolean }[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child instanceof HTMLElement && child !== dialog && child.tagName !== "SCRIPT") {
        changed.push({ element: child, inert: child.inert });
        child.inert = true;
      }
    }
    const pauseMedia = () => document.querySelectorAll<HTMLMediaElement>("video,audio").forEach((media) => media.pause());
    pauseMedia();
    document.addEventListener("play", pauseMedia, true);
    dialog.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      if (event.key === "Tab") {
        event.preventDefault();
        const button = dialog.querySelector<HTMLButtonElement>("button");
        (button ?? dialog).focus();
      }
    };
    document.addEventListener("keydown", trap, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      for (const { element, inert } of changed) element.inert = inert;
      document.removeEventListener("play", pauseMedia, true);
      document.removeEventListener("keydown", trap, true);
    };
  }, []);

  async function signOut() {
    setLeaving(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error();
      onSignedOut();
      window.location.assign("/");
    } catch {
      setError("Couldn't sign out. Please try again.");
      setLeaving(false);
    }
  }

  return createPortal(
    <div className="ban-overlay" ref={dialogRef} role="alertdialog" aria-modal="true" aria-label="BANNED" tabIndex={-1}>
      <div className="ban-panel">
        <div className="ban-brand" aria-hidden="true">
          {"someplace".split("").map((letter, i) => (
            <span key={i} style={{ color: ["#FF4FA3","#FF8A2B","#FFD23F","#4CE07A","#2EC7FF","#5B7CFF","#B65CFF","#FF4FA3","#2EC7FF"][i] }}>{letter}</span>
          ))}
        </div>
        <canvas ref={canvasRef} className="ban-canvas" width={W} height={H} role="img" aria-label="BANNED" />
        {ban.reason.trim() ? <p className="ban-reason">{ban.reason}</p> : null}
        <button type="button" className="ban-signout" onClick={() => void signOut()} disabled={leaving}>Sign out</button>
        {error ? <p className="ban-reason" role="status">{error}</p> : null}
      </div>
    </div>,
    document.body,
  );
}

export function BanStatus() {
  const [ban, setBan] = useState<Ban | null>(null);

  useEffect(() => {
    let active = true;
    let running = false;
    let queued = false;

    async function check() {
      if (!active) return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        const response = await fetch("/api/ban-status", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { banned?: boolean; reason?: string; avatar?: string | null };
        if (!active) return;
        if (data.banned) {
          const next = { reason: data.reason ?? "", avatar: data.avatar ?? null };
          setBan((previous) => previous && previous.reason === next.reason && previous.avatar === next.avatar ? previous : next);
        } else {
          setBan((previous) => {
            if (previous) window.setTimeout(() => window.location.reload(), 0);
            return null;
          });
        }
      } catch {
        // Keep the current screen while offline.
      } finally {
        running = false;
        if (queued && active) {
          queued = false;
          void check();
        }
      }
    }

    const visible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const trigger = () => void check();
    void check();
    const interval = window.setInterval(visible, 4000);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    window.addEventListener("pageshow", trigger);
    window.addEventListener("someplace-check-ban", trigger);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
      window.removeEventListener("pageshow", trigger);
      window.removeEventListener("someplace-check-ban", trigger);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  return ban ? <BanDialog ban={ban} onSignedOut={() => setBan(null)} /> : null;
}
