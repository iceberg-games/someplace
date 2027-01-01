"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { takeCreation, saveCreation, downloadBlob } from "@/lib/creation-store";
import {
  GIF_MAX_BYTES,
  drawCaptions,
  drawCover,
  encodeGif,
  ensureFonts,
  loadImage,
  loadVideo,
  seekVideo,
  type CaptionOptions,
  type RgbaFrame,
} from "@/lib/gif-encode";

type Source = "video" | "photos";
type Photo = { url: string; img: HTMLImageElement };

const MAX_CLIP = 6;

export default function GifMakerPage() {
  const [source, setSource] = useState<Source>("video");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(3);
  const [fps, setFps] = useState(10);
  const [size, setSize] = useState(320);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [delay, setDelay] = useState(0.5);
  const [caption, setCaption] = useState<CaptionOptions>({ top: "", bottom: "", font: "impact", color: "#ffffff" });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<{ url: string; blob: Blob; width: number; height: number } | null>(null);
  const [kenBurns, setKenBurns] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // Images handed over from the AI picture generator ("Animate into a GIF").
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("from") !== "ai") return;
    void takeCreation("gif-source").then(async (creation) => {
      if (!creation || creation.files.length === 0) return;
      const loaded: Photo[] = [];
      for (const f of creation.files.slice(0, 12)) {
        const url = URL.createObjectURL(f.blob);
        try {
          loaded.push({ url, img: await loadImage(url) });
        } catch {
          URL.revokeObjectURL(url);
        }
      }
      if (!loaded.length) return;
      setPhotos(loaded);
      setSource("photos");
      if (loaded.length === 1) {
        setKenBurns(true);
        setStatus("Loaded your AI picture. Press Make GIF to animate it with a slow zoom and pan.");
      } else {
        setDelay(0.35);
        setStatus("Loaded " + loaded.length + " AI pictures. Press Make GIF to turn them into an animation.");
      }
    });
  }, []);

  async function onVideo(file: File | undefined) {
    if (!file) return;
    setResult(null);
    setStatus("Loading video...");
    const url = URL.createObjectURL(file);
    try {
      const v = await loadVideo(url);
      let d = v.duration;
      if (!Number.isFinite(d) || d <= 0) {
        // Some iPhone recordings report Infinity until played.
        d = await new Promise<number>((resolve) => {
          v.currentTime = 1e6;
          v.onseeked = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
          setTimeout(() => resolve(Number.isFinite(v.duration) ? v.duration : 0), 3000);
        });
      }
      if (!d) throw new Error("Couldn't read that video's length. Try an MP4 or MOV clip.");
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(url);
      setDuration(d);
      setStart(0);
      setEnd(Math.min(MAX_CLIP, Math.round(d * 10) / 10));
      setStatus("Video loaded (" + d.toFixed(1) + "s). Pick the part you want, up to " + MAX_CLIP + " seconds.");
      if (videoRef.current) {
        videoRef.current.src = url;
      }
    } catch (err) {
      URL.revokeObjectURL(url);
      setStatus(err instanceof Error ? err.message : "Couldn't read that video.");
    }
  }

  async function onPhotos(list: FileList | null) {
    if (!list || list.length === 0) return;
    setResult(null);
    const loaded: Photo[] = [];
    for (const file of Array.from(list).slice(0, 30)) {
      const url = URL.createObjectURL(file);
      try {
        loaded.push({ url, img: await loadImage(url) });
      } catch {
        URL.revokeObjectURL(url);
      }
    }
    if (!loaded.length) {
      setStatus("Couldn't read those pictures. Try JPG or PNG files.");
      return;
    }
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos(loaded);
    setKenBurns(false);
    setStatus(loaded.length + (loaded.length === 1 ? " picture" : " pictures") + " loaded.");
  }

  function movePhoto(index: number, dir: -1 | 1) {
    const next = [...photos];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setPhotos(next);
  }

  async function makeGif() {
    if (busy) return;
    setBusy(true);
    setResult(null);
    setProgress(0);
    setStatus("Getting frames ready...");
    try {
      await ensureFonts();
      let frames: RgbaFrame[] = [];
      let aspect = 1;
      let grab: ((canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, w: number, h: number) => void)[] = [];

      if (source === "video") {
        if (!videoUrl) throw new Error("Choose a video clip first.");
        const video = await loadVideo(videoUrl);
        const clipStart = Math.max(0, Math.min(start, duration));
        const clipEnd = Math.min(duration, Math.max(clipStart + 0.2, Math.min(end, clipStart + MAX_CLIP)));
        const length = clipEnd - clipStart;
        const count = Math.max(2, Math.round(length * fps));
        aspect = (video.videoWidth || 1) / (video.videoHeight || 1);
        for (let i = 0; i < count; i++) {
          const t = clipStart + (i * length) / count;
          grab.push((canvas, ctx, w, h) => drawCover(ctx, video, video.videoWidth, video.videoHeight, w, h));
          (grab[grab.length - 1] as unknown as { t: number }).t = t;
        }
        // Capture frames sequentially (seeking must happen before each draw).
        const times = Array.from({ length: count }, (_, i) => clipStart + (i * length) / count);
        const captured: ImageData[] = [];
        let targetW = size;
        const build = async (w: number) => {
          const h = Math.max(2, Math.round(w / aspect / 2) * 2);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) throw new Error("Your browser couldn't draw the GIF.");
          captured.length = 0;
          for (let i = 0; i < times.length; i++) {
            await seekVideo(video, times[i]);
            drawCover(ctx, video, video.videoWidth, video.videoHeight, w, h);
            drawCaptions(ctx, w, h, caption);
            captured.push(ctx.getImageData(0, 0, w, h));
            setProgress(Math.round(((i + 1) / times.length) * 40));
            setStatus("Grabbing frames... " + (i + 1) + "/" + times.length);
          }
          return { w, h };
        };
        targetW = Math.min(size, video.videoWidth || size);
        let dims = await build(targetW);
        const delayMs = Math.round(1000 / fps);
        frames = captured.map((img) => ({ data: img.data, delay: delayMs }));
        await finish(frames, dims, async (scale) => {
          dims = await build(Math.max(96, Math.round(targetW * scale)));
          return { frames: captured.map((img) => ({ data: img.data, delay: delayMs })), dims };
        });
        return;
      }

      if (photos.length === 0) throw new Error("Choose some pictures first.");
      const first = photos[0].img;
      aspect = first.naturalWidth / first.naturalHeight;
      const steps: { img: HTMLImageElement; zoom: number; panX: number; panY: number; delay: number }[] = [];
      if (photos.length === 1 && kenBurns) {
        const n = 16;
        for (let i = 0; i < n; i++) {
          const p = i / (n - 1);
          const tri = p < 0.5 ? p * 2 : (1 - p) * 2; // ping-pong so it loops smoothly
          steps.push({ img: first, zoom: 1 + 0.25 * tri, panX: 0.2 + 0.6 * tri, panY: 0.5, delay: 90 });
        }
      } else {
        for (const p of photos) steps.push({ img: p.img, zoom: 1, panX: 0.5, panY: 0.5, delay: Math.round(delay * 1000) });
        if (steps.length === 1) steps.push({ ...steps[0] });
      }
      const render = (w: number) => {
        const h = Math.max(2, Math.round(w / aspect / 2) * 2);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Your browser couldn't draw the GIF.");
        return {
          w,
          h,
          frames: steps.map((s, i) => {
            drawCover(ctx, s.img, s.img.naturalWidth, s.img.naturalHeight, w, h, s.zoom, s.panX, s.panY);
            drawCaptions(ctx, w, h, caption);
            setProgress(Math.round(((i + 1) / steps.length) * 40));
            return { data: ctx.getImageData(0, 0, w, h).data, delay: s.delay };
          }),
        };
      };
      const base = Math.min(size, Math.max(first.naturalWidth, 160));
      const dims = render(base);
      await finish(dims.frames, dims, async (scale) => {
        const again = render(Math.max(96, Math.round(base * scale)));
        return { frames: again.frames, dims: again };
      });
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Couldn't make the GIF. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function finish(
    frames: RgbaFrame[],
    dims: { w: number; h: number },
    rebuild: (scale: number) => Promise<{ frames: RgbaFrame[]; dims: { w: number; h: number } }>,
  ) {
    let current = { frames, dims };
    let scale = 1;
    let colors = 256;
    for (let attempt = 0; attempt < 6; attempt++) {
      setStatus("Encoding GIF..." + (attempt ? " (making it smaller to fit 8 MB)" : ""));
      const bytes = await encodeGif(current.frames, current.dims.w, current.dims.h, colors, (p) =>
        setProgress(40 + Math.round(p * 60)),
      );
      if (bytes.length <= GIF_MAX_BYTES) {
        const blob = new Blob([bytes as BlobPart], { type: "image/gif" });
        if (result) URL.revokeObjectURL(result.url);
        setResult({ url: URL.createObjectURL(blob), blob, width: current.dims.w, height: current.dims.h });
        setProgress(100);
        setStatus(
          "Done! " + current.dims.w + "×" + current.dims.h + ", " + (bytes.length / 1024 / 1024).toFixed(2) + " MB" +
            (attempt ? " (scaled down to stay under 8 MB)" : ""),
        );
        setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
        return;
      }
      scale *= 0.75;
      if (attempt >= 2) colors = 128;
      current = await rebuild(scale);
    }
    throw new Error("This GIF is too big even when shrunk. Try a shorter clip or fewer pictures.");
  }

  async function postIt() {
    if (!result) return;
    try {
      await saveCreation("compose", {
        files: [{ blob: result.blob, name: "someplace-gif-" + Date.now() + ".gif", type: "image/gif" }],
        createdAt: Date.now(),
      });
      window.location.href = "/compose?attach=creation";
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Couldn't send it to the post page.");
    }
  }

  const clipLen = Math.max(0, Math.min(end, start + MAX_CLIP) - start);

  return (
    <Shell>
      <div className="stack create-page">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>🎞️ GIF Maker</h2>
          <Link className="btn sm" href="/create">All create tools</Link>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Turn a video clip or a few pictures into a GIF, add meme captions, then post or download it. Everything happens on your phone, free.
        </p>

        <div className="row">
          <button type="button" className={"chip" + (source === "video" ? " active" : "")} onClick={() => setSource("video")}>🎬 From a video</button>
          <button type="button" className={"chip" + (source === "photos" ? " active" : "")} onClick={() => setSource("photos")}>🖼️ From pictures</button>
        </div>

        <div className="card stack">
          {source === "video" ? (
            <>
              <label>
                Video clip (MP4, MOV, WebM)
                <input type="file" accept="video/*,.mp4,.mov,.m4v,.webm" onChange={(e) => void onVideo(e.target.files?.[0])} />
              </label>
              {videoUrl ? (
                <>
                  <video ref={videoRef} src={videoUrl} className="media" controls playsInline muted preload="auto" />
                  <label>
                    Start: {start.toFixed(1)}s
                    <input
                      type="range" min={0} max={Math.max(0, duration - 0.2)} step={0.1} value={start}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setStart(v);
                        if (end <= v + 0.2) setEnd(Math.min(duration, v + 0.5));
                        if (end > v + MAX_CLIP) setEnd(v + MAX_CLIP);
                        if (videoRef.current) videoRef.current.currentTime = v;
                      }}
                    />
                  </label>
                  <label>
                    End: {Math.min(end, start + MAX_CLIP).toFixed(1)}s (clip length {clipLen.toFixed(1)}s, max {MAX_CLIP}s)
                    <input
                      type="range" min={Math.min(duration, start + 0.2)} max={Math.min(duration, start + MAX_CLIP)} step={0.1}
                      value={Math.min(end, start + MAX_CLIP)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setEnd(v);
                        if (videoRef.current) videoRef.current.currentTime = v;
                      }}
                    />
                  </label>
                  <label>
                    Frames per second: {fps}
                    <input type="range" min={4} max={20} step={1} value={fps} onChange={(e) => setFps(Number(e.target.value))} />
                  </label>
                </>
              ) : null}
            </>
          ) : (
            <>
              <label>
                Pictures (pick several for a slideshow)
                <input type="file" accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.heic" multiple onChange={(e) => void onPhotos(e.target.files)} />
              </label>
              {photos.length ? (
                <div className="gif-thumbs">
                  {photos.map((p, i) => (
                    <div key={p.url} className="gif-thumb">
                      <img src={p.url} alt={"Picture " + (i + 1)} />
                      <div className="row" style={{ gap: 4, justifyContent: "center" }}>
                        <button type="button" className="btn sm" onClick={() => movePhoto(i, -1)} aria-label="Move earlier">◀</button>
                        <button type="button" className="btn sm" onClick={() => movePhoto(i, 1)} aria-label="Move later">▶</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {photos.length === 1 ? (
                <label className="row">
                  <input type="checkbox" checked={kenBurns} onChange={(e) => setKenBurns(e.target.checked)} /> Animate this one picture with a slow zoom and pan
                </label>
              ) : null}
              {photos.length > 1 ? (
                <label>
                  Time per picture: {delay.toFixed(2)}s
                  <input type="range" min={0.1} max={2} step={0.05} value={delay} onChange={(e) => setDelay(Number(e.target.value))} />
                </label>
              ) : null}
            </>
          )}

          <label>
            Size (width)
            <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
              <option value={240}>Small (240px)</option>
              <option value={320}>Medium (320px)</option>
              <option value={480}>Large (480px)</option>
              <option value={640}>Huge (640px)</option>
            </select>
          </label>
        </div>

        <div className="card stack">
          <strong>Meme captions</strong>
          <input placeholder="Top text" maxLength={80} value={caption.top} onChange={(e) => setCaption({ ...caption, top: e.target.value })} />
          <input placeholder="Bottom text" maxLength={80} value={caption.bottom} onChange={(e) => setCaption({ ...caption, bottom: e.target.value })} />
          <div className="row">
            <label style={{ flex: 1 }}>
              Font
              <select value={caption.font} onChange={(e) => setCaption({ ...caption, font: e.target.value as "pixel" | "impact" })}>
                <option value="impact">Impact (classic meme)</option>
                <option value="pixel">Pixel</option>
              </select>
            </label>
            <label>
              Color
              <input type="color" value={caption.color} onChange={(e) => setCaption({ ...caption, color: e.target.value })} style={{ width: 56, height: 38, padding: 2 }} />
            </label>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {["#ffffff", "#ffff00", "#ff4d6d", "#3fd1ff", "#7CFC00", "#000000"].map((c) => (
              <button key={c} type="button" aria-label={"Color " + c} className="swatch" style={{ background: c }} onClick={() => setCaption({ ...caption, color: c })} />
            ))}
          </div>
        </div>

        <button className="btn primary" type="button" disabled={busy} onClick={() => void makeGif()}>
          {busy ? "Making GIF..." : "✨ Make GIF"}
        </button>

        {busy || progress > 0 ? (
          <div className="progress-track" aria-label="GIF progress">
            <div className="progress-fill" style={{ width: progress + "%" }} />
          </div>
        ) : null}
        {status ? <p style={{ margin: 0 }}>{status}</p> : null}

        {result ? (
          <div className="card stack" ref={resultRef}>
            <strong>Preview</strong>
            <img className="media" src={result.url} alt="Your new GIF" style={{ imageRendering: "auto" }} />
            <div className="row">
              <button className="btn primary" type="button" onClick={() => void postIt()}>📮 Post it</button>
              <button className="btn" type="button" onClick={() => downloadBlob(result.blob, "someplace-" + Date.now() + ".gif")}>⬇️ Download</button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Post it opens the normal post page with your GIF attached. It gets checked like any other upload. On iPhone, if Download opens the GIF, press and hold it and choose Save to Photos.
            </p>
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
