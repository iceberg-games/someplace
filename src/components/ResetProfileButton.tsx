"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/client";
import { refreshAvatars } from "./Avatar";

export function ResetProfileButton({
  id,
  username,
  onDone,
}: {
  id: string;
  username: string;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, busy]);

  return (
    <>
      <button className="btn sm danger-btn" type="button" onClick={() => { setError(""); setOpen(true); }}>
        Reset to default profile
      </button>
      {open ? createPortal(
        <div className="reset-modal-backdrop">
          <div className="card stack reset-modal" role="dialog" aria-modal="true" aria-labelledby={"reset-title-" + id}>
            <h3 id={"reset-title-" + id}>Reset @{username} to default profile?</h3>
            <p style={{ margin: 0 }}>
              This removes their avatar, banner, bio, and profile customizations. Their account, posts, followers, and chats will stay.
            </p>
            <label className="row" style={{ gap: 8 }}>
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} style={{ width: "auto" }} />
              Notify user: "Your profile was reset by a moderator"
            </label>
            {error ? <p className="danger">{error}</p> : null}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn sm" type="button" autoFocus disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
              <button
                className="btn sm danger-btn"
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await api("/api/admin/profile-actions", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "reset-profile", id, confirm: true, notify }),
                    });
                    setOpen(false);
                    refreshAvatars();
                    onDone?.();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Couldn't reset profile.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Resetting..." : "Reset profile"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
