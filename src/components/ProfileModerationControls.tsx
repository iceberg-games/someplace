"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/client";
import { refreshAvatars } from "./Avatar";
import { GifPicker } from "./GifPicker";

export function ProfileModerationControls({
  id, username, locked: initialLocked = false, onDone,
}: {
  id: string;
  username: string;
  locked?: boolean;
  onDone?: () => void;
}) {
  const [locked, setLocked] = useState(initialLocked);
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [gif, setGif] = useState<{ url: string; preview: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => setLocked(initialLocked), [initialLocked]);

  useEffect(() => {
    if (!file) {
      setPreview(gif?.preview ?? null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, gif]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, busy]);

  function start() {
    setFile(null);
    setGif(null);
    setPreview(null);
    setPicker(false);
    setRights(false);
    setError("");
    setNote("");
    setOpen(true);
  }

  async function toggle() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const result = await api("/api/admin/profile-actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: locked ? "unlock-profile" : "lock-profile", id }),
      });
      setLocked(Boolean(result.locked));
      setNote(result.locked ? "Profile editing locked." : "Profile editing unlocked.");
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change profile editing.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!file && !gif) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("id", id);
      if (file) form.set("avatar", file);
      else if (gif) form.set("avatarGifUrl", gif.url);
      form.set("declaredRights", String(rights));
      await api("/api/admin/avatar", { method: "POST", body: form });
      refreshAvatars();
      setOpen(false);
      setNote("Profile picture changed.");
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change this profile picture.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="profile-moderation row">
      <button type="button" className="btn sm" onClick={start} disabled={busy}>Change profile picture</button>
      <button type="button" className="btn sm" onClick={() => void toggle()} disabled={busy} aria-pressed={locked}>
        {locked ? "Unlock profile editing" : "Lock profile editing"}
      </button>
      {locked ? <span className="badge">Profile locked</span> : null}
      {note ? <span className="muted" role="status" style={{ fontSize: 13 }}>{note}</span> : null}
      {error && !open ? <span className="danger" role="alert">{error}</span> : null}
      {open ? createPortal(
        <div className="reset-modal-backdrop">
          <div className="card stack reset-modal" role="dialog" aria-modal="true" aria-label={"Change profile picture for @" + username}>
            <h3>Change @{username}&apos;s profile picture</h3>
            <p className="muted" style={{ margin: 0 }}>Upload an image or GIF up to 8 MB, or choose a GIF. The picture will still be checked by moderation.</p>
            <label className="stack">
              Upload image or GIF
              <input type="file" accept="image/*" disabled={busy} onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                setGif(null);
                if (selected && selected.size > 8 * 1024 * 1024) {
                  setFile(null);
                  setError("Image and GIF limit is 8 MB.");
                  return;
                }
                setError("");
                setFile(selected);
              }} />
            </label>
            <button type="button" className="btn sm" disabled={busy} onClick={() => setPicker((v) => !v)}>
              {picker ? "Close GIF picker" : "Choose a GIF"}
            </button>
            {picker ? <GifPicker onPick={(choice) => {
              setFile(null);
              setGif({ url: choice.url, preview: choice.preview });
              setPicker(false);
              setError("");
            }} /> : null}
            {preview ? <img src={preview} alt="New profile picture preview" style={{ width: 112, height: 112, objectFit: "cover", borderRadius: 16, alignSelf: "center" }} /> : null}
            <label className="row" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={rights} disabled={busy} onChange={(e) => setRights(e.target.checked)} style={{ width: "auto" }} />
              <span>I have permission to use this image</span>
            </label>
            {error ? <p className="danger" role="alert">{error}</p> : null}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn sm" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="btn sm primary" disabled={busy || (!file && !gif)} onClick={() => void save()}>
                {busy ? "Checking and saving..." : "Set profile picture"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
