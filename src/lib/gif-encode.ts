// Client-side GIF encoding helpers. Encoding runs in a web worker (gif-worker.js) with a main-thread fallback.

export const GIF_MAX_BYTES = 8 * 1024 * 1024;

export type CaptionOptions = {
  top: string;
  bottom: string;
  font: "pixel" | "impact";
  color: string;
};

export type RgbaFrame = { data: Uint8ClampedArray; delay: number };

let worker: Worker | null = null;
let seq = 0;

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker("/gif-worker.js", { type: "module" });
    } catch {
      worker = null;
    }
  }
  return worker;
}

async function encodeOnMain(frames: RgbaFrame[], width: number, height: number, colors: number, onProgress: (p: number) => void) {
  const url = "/gifenc.esm.js";
  const mod = (await import(/* webpackIgnore: true */ url)) as {
    GIFEncoder: () => { writeFrame: (i: Uint8Array, w: number, h: number, o: object) => void; finish: () => void; bytes: () => Uint8Array };
    quantize: (d: Uint8Array, n: number, o?: object) => number[][];
    applyPalette: (d: Uint8Array, p: number[][], f?: string) => Uint8Array;
  };
  const gif = mod.GIFEncoder();
  for (let i = 0; i < frames.length; i++) {
    const rgba = new Uint8Array(frames[i].data.buffer, frames[i].data.byteOffset, frames[i].data.byteLength);
    const palette = mod.quantize(rgba, colors, { format: "rgb565" });
    const index = mod.applyPalette(rgba, palette, "rgb565");
    gif.writeFrame(index, width, height, { palette, delay: frames[i].delay, repeat: 0 });
    onProgress((i + 1) / frames.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  return gif.bytes();
}

export function encodeGif(
  frames: RgbaFrame[],
  width: number,
  height: number,
  colors: number,
  onProgress: (p: number) => void,
): Promise<Uint8Array> {
  const w = getWorker();
  if (!w) return encodeOnMain(frames, width, height, colors, onProgress);
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const cleanup = () => {
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
    };
    const onMessage = (event: MessageEvent) => {
      const msg = event.data as { id: number; progress?: number; done?: boolean; bytes?: ArrayBuffer; error?: string };
      if (msg.id !== id) return;
      if (msg.error) {
        cleanup();
        reject(new Error(msg.error));
      } else if (msg.done && msg.bytes) {
        cleanup();
        resolve(new Uint8Array(msg.bytes));
      } else if (typeof msg.progress === "number") {
        onProgress(msg.progress);
      }
    };
    const onError = () => {
      cleanup();
      worker = null;
      encodeOnMain(frames, width, height, colors, onProgress).then(resolve, reject);
    };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    const buffers = frames.map((f) => f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength));
    w.postMessage({ id, frames: buffers, width, height, delays: frames.map((f) => f.delay), colors }, buffers);
  });
}

export function pixelFontFamily(): string {
  if (typeof document === "undefined") return "monospace";
  const v = getComputedStyle(document.body).getPropertyValue("--font-pixel").trim();
  return v ? v + ", monospace" : "monospace";
}

export async function ensureFonts(): Promise<void> {
  try {
    await document.fonts.load("16px " + pixelFontFamily());
    await document.fonts.ready;
  } catch {
    // fonts are optional
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** Draws meme-style captions with a thick outline. */
export function drawCaptions(ctx: CanvasRenderingContext2D, width: number, height: number, caption: CaptionOptions): void {
  const top = caption.top.trim();
  const bottom = caption.bottom.trim();
  if (!top && !bottom) return;
  const pixel = caption.font === "pixel";
  const family = pixel ? pixelFontFamily() : 'Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Black", sans-serif';
  let size = Math.round(width / (pixel ? 16 : 8));
  size = Math.max(pixel ? 8 : 14, size);
  ctx.save();
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  const draw = (text: string, position: "top" | "bottom") => {
    const content = pixel ? text : text.toUpperCase();
    let fontSize = size;
    let lines: string[] = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      ctx.font = (pixel ? "" : "bold ") + fontSize + "px " + family;
      lines = wrapLines(ctx, content, width * 0.94);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (widest <= width * 0.94 && lines.length * fontSize * 1.2 < height * 0.45) break;
      fontSize = Math.max(pixel ? 6 : 10, Math.round(fontSize * 0.85));
    }
    ctx.font = (pixel ? "" : "bold ") + fontSize + "px " + family;
    const lineHeight = fontSize * (pixel ? 1.35 : 1.12);
    const pad = Math.round(height * 0.04) + fontSize * 0.2;
    ctx.lineWidth = Math.max(2, fontSize / (pixel ? 5 : 7));
    ctx.strokeStyle = "#000";
    ctx.fillStyle = caption.color || "#fff";
    lines.forEach((line, i) => {
      const y = position === "top" ? pad + fontSize + i * lineHeight : height - pad - (lines.length - 1 - i) * lineHeight;
      ctx.strokeText(line, width / 2, y);
      ctx.fillText(line, width / 2, y);
    });
  };
  if (top) {
    ctx.textBaseline = "alphabetic";
    draw(top, "top");
  }
  if (bottom) draw(bottom, "bottom");
  ctx.restore();
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't read that image."));
    img.src = src;
  });
}

export function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    const timer = setTimeout(() => reject(new Error("That video took too long to load. Try a shorter clip.")), 30_000);
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve(video);
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Couldn't read that video. Try an MP4 or MOV clip."));
    };
    video.src = src;
    video.load();
  });
}

export function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    video.addEventListener("seeked", finish);
    const target = Math.max(0, Math.min(time, Math.max(0, (video.duration || 0) - 0.05)));
    if (Math.abs(video.currentTime - target) < 0.001 && video.readyState >= 2) {
      // Force a decode on iOS by nudging slightly.
      video.currentTime = Math.min(target + 0.001, Math.max(0, (video.duration || 0) - 0.01));
    } else {
      video.currentTime = target;
    }
    setTimeout(finish, 4000);
  });
}

/** Draws a source into the canvas with "cover" cropping. zoom/pan are for Ken Burns animation. */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  width: number,
  height: number,
  zoom = 1,
  panX = 0.5,
  panY = 0.5,
): void {
  const scale = Math.max(width / sw, height / sh) * zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (width - dw) * panX;
  const dy = (height - dh) * panY;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, dx, dy, dw, dh);
}
