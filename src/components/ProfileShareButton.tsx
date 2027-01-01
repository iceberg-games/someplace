"use client";

import { useState } from "react";
import qrcode from "qrcode-generator";

function qrDataUrl(text: string): string {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const scale = 10;
  const quiet = 4;
  const size = (n + quiet * 2) * scale;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#1a1030";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
    }
  }
  return canvas.toDataURL("image/png");
}

export function ProfileShareButton({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const [img, setImg] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");

  function toggle() {
    if (!open) {
      const link = `${window.location.origin}/u/${encodeURIComponent(username)}`;
      setUrl(link);
      try {
        setImg(qrDataUrl(link));
      } catch {
        setImg("");
      }
    }
    setOpen((o) => !o);
  }

  return (
    <>
      <button className="btn sm" type="button" onClick={toggle}>🔗 Share</button>
      {open ? (
        <div className="qr-backdrop" onClick={() => setOpen(false)}>
          <div className="card stack qr-card" role="dialog" aria-label="Share profile" onClick={(e) => e.stopPropagation()}>
            <strong>Share @{username}</strong>
            {img ? <img className="qr-img" src={img} alt={`QR code for @${username}'s profile`} /> : <p className="muted">Couldn't make a QR code.</p>}
            <p className="muted" style={{ margin: 0, fontSize: 12, overflowWrap: "anywhere" }}>{url}</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button
                className="btn sm"
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(url);
                  setNote("Link copied!");
                }}
              >
                Copy link
              </button>
              {img ? (
                <a className="btn sm primary" href={img} download={`someplace-${username}-qr.png`}>Download QR</a>
              ) : null}
              <button className="btn sm" type="button" onClick={() => setOpen(false)}>Close</button>
            </div>
            {note ? <p className="muted" style={{ margin: 0 }}>{note}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
