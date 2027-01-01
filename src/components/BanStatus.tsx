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
const SLIME = "#4CE04A";
const DARK_SLIME = "#1FA83B";
const BRIGHT_SLIME = "#B6FF72";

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

/** Draw a big cartoon mallet. Angle 0 points up; positive angles turn clockwise. */
function hammer(c: Ctx, x: number, y: number, angle: number) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.rotate(angle);
  rect(c, -3, -27, 6, 32, INK);
  rect(c, -2, -27, 4, 30, "#E8AA52");
  rect(c, -2, -27, 1, 30, "#FFE19A");
  rect(c, -2, -3, 4, 6, "#7B61D9");
  rect(c, -15, -36, 30, 16, INK);
  rect(c, -13, -38, 26, 20, INK);
  rect(c, -13, -35, 26, 14, "#4CC9F0");
  rect(c, -11, -36, 22, 16, "#4CC9F0");
  rect(c, -13, -35, 5, 14, "#FFD23F");
  rect(c, 8, -35, 5, 14, "#FFD23F");
  rect(c, -7, -34, 14, 2, "#B8F0FF");
  rect(c, -11, -23, 22, 2, "#288BC4");
  c.restore();
}

const AV_X = 67;
const AV_Y = 34;
const AV = 32;

function drawAvatar(c: Ctx, avatar: HTMLCanvasElement, squish: number) {
  const height = Math.max(6, Math.round(lerp(AV, 6, squish)));
  const width = Math.round(lerp(AV, 44, squish));
  const x = Math.round(AV_X + AV / 2 - width / 2);
  const y = AV_Y + AV - height;
  rect(c, x - 1, y - 1, width + 2, height + 2, "#FFF8EC");
  c.drawImage(avatar, 0, 0, AV, AV, x, y, width, height);
}

function star(c: Ctx, x: number, y: number, color: string, scale = 1) {
  const rows = ["..#..", "..#..", "#####", ".###.", ".#.#."];
  rows.forEach((line, yy) => line.split("").forEach((bit, xx) => {
    if (bit === "#") rect(c, x + (xx - 2) * scale, y + (yy - 2) * scale, scale, scale, color);
  }));
}

const BONK: Record<string, string[]> = {
  B: ["110", "101", "110", "101", "110"],
  O: ["010", "101", "101", "101", "010"],
  N: ["101", "111", "111", "111", "101"],
  K: ["101", "101", "110", "101", "101"],
};

function drawBonk(c: Ctx, age: number) {
  const puff = [[-10,0,7],[-5,-5,8],[3,-6,8],[10,-1,7],[5,4,7],[-4,4,7]] as const;
  for (const [x,y,r] of puff) {
    c.fillStyle = INK;
    c.beginPath(); c.arc(65 + x, 14 + y, r + 1, 0, Math.PI * 2); c.fill();
  }
  for (const [x,y,r] of puff) {
    c.fillStyle = "#FFF8EC";
    c.beginPath(); c.arc(65 + x, 14 + y, r, 0, Math.PI * 2); c.fill();
  }
  "BONK".split("").forEach((letter, i) => {
    BONK[letter].forEach((line, y) => line.split("").forEach((bit, x) => {
      if (bit === "1") rect(c, 50 + i * 8 + x * 2, 10 + y * 2, 2, 2, "#6B35B5");
    }));
  });
  const p = Math.min(1, age / 500);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI;
    star(c, 83 + Math.cos(a) * (13 + p * 17), 57 + Math.sin(a) * (9 + p * 15), i % 2 ? "#FFD23F" : "#FFF8EC");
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
  const since = t - 1850;
  let squish = 0;
  if (hit) {
    if (since < 180) squish = clamp(since / 180);
    else if (since < 400) squish = 1 - .18 * ((since - 180) / 220);
    else squish = .82 + .18 * clamp((since - 400) / 200);
  }
  // Reset the hammer and avatar together at the start of each loop.
  drawAvatar(c, avatar, squish);

  let hx = 32, hy = 57, angle = -.25;
  let mx = 12, my = 43;
  if (t < 650) {
    my += Math.floor(t / 300) % 2;
  } else if (t < 1500) {
    const p = clamp((t - 650) / 850);
    hx = lerp(32, 40, p);
    hy = lerp(57, 65, p);
    angle = lerp(-.25, .65, p);
    mx = lerp(12, 24, p);
  } else if (t < 1850) {
    const p = clamp((t - 1500) / 350);
    hx = lerp(40, 55, p * p);
    hy = lerp(65, 68, p * p);
    angle = lerp(.65, 1.43, p * p);
    mx = lerp(24, 32, p);
  } else if (t < 2500) {
    mx = 32;
    hx = 55;
    hy = lerp(68, 71, squish);
    angle = lerp(1.43, 2.05, squish);
  } else if (t < 3200) {
    const p = clamp((t - 2500) / 700);
    mx = lerp(32, 12, p);
    hx = lerp(55, 32, p);
    hy = lerp(71, 57, p);
    angle = lerp(2.05, -.25, p);
  } else {
    my += Math.floor(t / 400) % 2;
  }

  mascot(c, mx, my);
  const shoulderX = mx + 21, shoulderY = my + 14;
  const steps = Math.max(Math.abs(hx - shoulderX), Math.abs(hy - shoulderY), 1);
  for (let i = 0; i <= steps; i++) rect(c, lerp(shoulderX, hx, i / steps) - 1, lerp(shoulderY, hy, i / steps) - 1, 3, 3, INK);
  for (let i = 0; i <= steps; i++) rect(c, lerp(shoulderX, hx, i / steps), lerp(shoulderY, hy, i / steps), 1, 1, "#FFD23F");
  hammer(c, hx, hy, angle);
  rect(c, hx - 1, hy - 1, 3, 3, "#FFD23F");

  if (!hit) return;
  if (since < 1500) {
    drawBonk(c, since);
  } else {
    for (let i = 0; i < 3; i++) {
      const a = since / 450 + i * Math.PI * 2 / 3;
      star(c, 83 + Math.cos(a) * 18, 51 + Math.sin(a) * 4, "#FFD23F");
    }
  }

  // Green slime drops form the letters.
  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      rect(c, p.x, p.y + 1, 1, 1, INK);
      rect(c, p.x + 1, p.y, 1, 1, INK);
    } else if (since > arrival - 550 && p.x % 3 === 1 && p.row % 3 === 0) {
      const progress = clamp((since - (arrival - 550)) / 550);
      const x = lerp(85 + ((p.x % 7) - 3), p.x, progress);
      const y = lerp(70, p.y, progress * progress);
      rect(c, x, y, 2, 3, SLIME);
    }
  }

  [7,10,31,43,58,73,76,88,103].forEach((x, i) => {
    const p = clamp((since - 1900 - i * 60) / 1200);
    const length = Math.round(p * (3 + ((i * 5) % 7)));
    if (length > 0) {
      rect(c, x, 119, 2, length, DARK_SLIME);
      rect(c, x, 119, 1, Math.max(1, length - 1), SLIME);
      rect(c, x, 119 + length, 2, 1, SLIME);
    }
    if (since > 2000) {
      const fall = ((since - 2000 + i * 230) % 1600) / 1600;
      if (fall > .55) {
        rect(c, x, 124 + (fall - .55) * 19, 1, 2, SLIME);
      }
    }
  });

  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      rect(c, p.x, p.y, 1, 1, p.row === 0 ? BRIGHT_SLIME : p.row >= 19 ? DARK_SLIME : SLIME);
    }
  }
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
