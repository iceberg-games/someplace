"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { downloadBlob, saveCreation } from "@/lib/creation-store";

type Result = { id: string; url: string; blob: Blob };

const STYLES = [
  { id: "pixel", label: "👾 Pixel art" },
  { id: "cartoon", label: "🎨 Cartoon" },
  { id: "realistic", label: "📷 Realistic" },
  { id: "anime", label: "🌸 Anime" },
  { id: "3d", label: "🧊 3D" },
];

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(",");
  const bin = atob(b64 ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: /data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg" });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AiPicturePage() {
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("pixel");
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const cancelRef = useRef(false);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/me", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => setSignedIn(Boolean(d.user)))
      .catch(() => setSignedIn(null));
    return () => {
      cancelRef.current = true;
    };
  }, []);

  async function requestOne(): Promise<{ blob: Blob; url: string } | { error: string; fatal: boolean }> {
    for (let tries = 0; tries < 4; tries++) {
      let res: Response;
      try {
        res = await fetch("/api/ai-image", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ prompt, style }),
          signal: AbortSignal.timeout(115_000),
        });
      } catch {
        return { error: "The connection dropped or it took too long. Please try again.", fatal: false };
      }
      const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string; retryAfter?: number };
      if (res.ok && data.image) {
        const blob = dataUrlToBlob(data.image);
        return { blob, url: URL.createObjectURL(blob) };
      }
      if (res.status === 429 && data.retryAfter && tries < 3) {
        for (let s = data.retryAfter; s > 0; s--) {
          if (cancelRef.current) return { error: "Stopped.", fatal: true };
          setStatus("The free AI service makes one picture at a time. Next picture in " + s + "s...");
          await sleep(1000);
        }
        continue;
      }
      if (res.status === 401) return { error: "Sign in to make AI pictures.", fatal: true };
      return { error: data.error || "Couldn't make that picture. Please try again.", fatal: res.status === 422 || res.status === 429 };
    }
    return { error: "The free AI picture service is still busy. Please try again in a minute.", fatal: true };
  }

  async function generate() {
    if (busy) return;
    if (prompt.trim().length < 2) {
      setError("Type what you want to see first, like \"a dragon flying over a castle\".");
      return;
    }
    setBusy(true);
    setError("");
    cancelRef.current = false;
    const made: Result[] = [];
    for (let i = 0; i < count; i++) {
      setStatus(count > 1 ? "Making picture " + (i + 1) + " of " + count + "..." : "Making your picture...");
      const r = await requestOne();
      if ("error" in r) {
        setError(r.error);
        if (r.fatal) break;
        continue;
      }
      made.push({ id: Date.now() + "-" + i, url: r.url, blob: r.blob });
      setResults((prev) => [...made]);
    }
    if (made.length) {
      setStatus(made.length === count ? "Done! Pick what to do with your picture" + (made.length > 1 ? "s" : "") + "." : "Made " + made.length + " of " + count + ".");
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } else {
      setStatus("");
    }
    setBusy(false);
  }

  async function useAsPost(items: Result[]) {
    try {
      await saveCreation("compose", {
        files: items.map((r, i) => ({ blob: r.blob, name: "ai-picture-" + (i + 1) + ".jpg", type: "image/jpeg" })),
        caption: prompt.trim().slice(0, 200),
        createdAt: Date.now(),
      });
      window.location.href = "/compose?attach=creation";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send it to the post page.");
    }
  }

  async function useAsProfile(item: Result, slot: "avatar" | "banner") {
    setError("");
    setStatus("Setting your " + slot + "...");
    const form = new FormData();
    form.set("slot", slot);
    form.set("file", new File([item.blob], "ai-" + slot + ".jpg", { type: "image/jpeg" }));
    try {
      const res = await fetch("/api/profile/picture", { method: "POST", credentials: "same-origin", body: form });
      const data = (await res.json().catch(() => ({}))) as { error?: string; username?: string };
      if (!res.ok) throw new Error(data.error || "Couldn't update your profile.");
      setStatus("Done! Your " + slot + " is updated. " + (data.username ? "See it on your channel." : ""));
    } catch (err) {
      setStatus("");
      setError(err instanceof Error ? err.message : "Couldn't update your profile.");
    }
  }

  async function animate(items: Result[]) {
    try {
      await saveCreation("gif-source", {
        files: items.map((r, i) => ({ blob: r.blob, name: "ai-" + (i + 1) + ".jpg", type: "image/jpeg" })),
        mode: items.length > 1 ? "slideshow" : "kenburns",
        createdAt: Date.now(),
      });
      window.location.href = "/create/gif?from=ai";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open the GIF Maker.");
    }
  }

  return (
    <Shell>
      <div className="stack create-page">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>🤖 AI Picture Maker</h2>
          <Link className="btn sm" href="/create">All create tools</Link>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Describe a picture and the AI draws it. Monsters, spooky scenes, and action are welcome. Sexual or nude pictures and pictures with blood, gore, or graphic injuries are blocked.
        </p>
        {signedIn === false ? (
          <p className="notice">
            <Link href="/login">Sign in</Link> to make AI pictures.
          </p>
        ) : null}

        <div className="card stack">
          <label>
            What should it draw?
            <textarea
              value={prompt}
              maxLength={300}
              rows={3}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. a pixel knight fighting a slime"
            />
          </label>
          <div>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Style</div>
            <div className="row" style={{ gap: 6 }}>
              {STYLES.map((s) => (
                <button key={s.id} type="button" className={"chip" + (style === s.id ? " active" : "")} onClick={() => setStyle(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>How many pictures?</div>
            <div className="row" style={{ gap: 6 }}>
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" className={"chip" + (count === n ? " active" : "")} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void generate()}>
            {busy ? "Drawing..." : "✨ Generate"}
          </button>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Free AI service: it makes about one picture every 45 seconds, so more pictures take longer. Up to 20 pictures per hour.
          </p>
          {busy ? <p className="notice"><span className="loading-pixels"><i /><i /><i /></span> {status}</p> : status ? <p style={{ margin: 0 }}>{status}</p> : null}
          {error ? <p style={{ margin: 0, color: "#ff6b81" }}>{error}</p> : null}
        </div>

        {results.length ? (
          <div className="card stack" ref={resultsRef}>
            <strong>Your pictures</strong>
            <div className={"ai-grid" + (results.length === 1 ? " single" : "")}>
              {results.map((r, i) => (
                <div key={r.id} className="ai-result stack">
                  <img src={r.url} alt={"AI picture " + (i + 1)} />
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn sm primary" type="button" onClick={() => void useAsPost([r])}>📮 Use as post</button>
                    <button className="btn sm" type="button" onClick={() => void useAsProfile(r, "avatar")}>🙂 Use as avatar</button>
                    <button className="btn sm" type="button" onClick={() => void useAsProfile(r, "banner")}>🏞️ Use as banner</button>
                    <button className="btn sm" type="button" onClick={() => downloadBlob(r.blob, "someplace-ai-" + (i + 1) + ".jpg")}>⬇️ Save</button>
                  </div>
                  {results.length > 1 ? (
                    <button className="btn sm" type="button" onClick={() => void animate([r])} style={{ alignSelf: "flex-start" }}>🎞️ Animate this one into a GIF</button>
                  ) : null}
                </div>
              ))}
            </div>
            <div className="row">
              {results.length > 1 ? (
                <button className="btn sm" type="button" onClick={() => void useAsPost(results)}>📮 Post all {results.length}</button>
              ) : null}
              <button className="btn sm" type="button" onClick={() => void animate(results)}>
                🎞️ Animate {results.length > 1 ? "these " + results.length : "it"} into a GIF
              </button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Animated avatars and banners need the animated profile perk (100 followers, testers or the owner). Pictures are checked by the safety filter before they show up.
            </p>
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
