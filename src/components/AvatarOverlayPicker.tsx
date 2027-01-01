"use client";

import { Avatar } from "./Avatar";
import { AVATAR_OVERLAYS, type AvatarOverlay } from "@/lib/avatar-overlays";

export function AvatarOverlayPicker({
  value, onChange, username, frame, src,
}: {
  value?: AvatarOverlay;
  onChange: (value: AvatarOverlay) => void;
  username: string;
  frame: string;
  src: string | null;
}) {
  return (
    <div className="stack" id="avatar-decorations">
      <div>
        <h3>Avatar decorations</h3>
        <p className="muted" style={{ margin: "4px 0 0" }}>Free for everyone. Combine a decoration with any frame you can use.</p>
      </div>
      <div className="overlay-picker" role="group" aria-label="Avatar decorations">
        {AVATAR_OVERLAYS.filter((item) => item.id !== "owner-rainbow" || username.toLowerCase() === "spof").map((item) => {
          const selected = (value ?? "none") === item.id;
          return (
            <button type="button" key={item.id}
              className={"overlay-choice" + (selected ? " selected" : "")}
              aria-pressed={selected} data-overlay-choice={item.id}
              onClick={() => onChange(item.id)}>
              <span className="overlay-choice-art">
                <Avatar preview size={52} frame={frame} overlay={item.id} username={username} src={src} />
              </span>
              <span>{item.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
