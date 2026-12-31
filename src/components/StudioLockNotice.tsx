"use client";

import { useEffect, useRef, useState } from "react";

export function StudioLockNotice({ initialLocked = false }: { initialLocked?: boolean }) {
  const [locked, setLocked] = useState(initialLocked);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const r = await fetch("/api/profile/lock", { credentials: "same-origin", cache: "no-store" });
        if (!r.ok) return;
        const data = await r.json() as { locked?: boolean };
        if (active) setLocked(Boolean(data.locked));
      } catch {
        // The server still enforces the lock when saving.
      }
    };
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 8000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!locked || !form) return;
    const disabled = new Set<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>();
    const apply = () => {
      form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>("input, select, textarea, button").forEach((el) => {
        if (el.closest(".chip-row")) return;
        if (!el.disabled) {
          el.disabled = true;
          disabled.add(el);
        }
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(form, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    const prevent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    form.addEventListener("submit", prevent, true);
    return () => {
      observer.disconnect();
      form.removeEventListener("submit", prevent, true);
      disabled.forEach((el) => { el.disabled = false; });
    };
  }, [locked, initialLocked]);

  return (
    <div ref={ref} hidden={!locked} className="card stack" role="status" style={{ border: "2px solid #ffd23f" }}>
      <strong>Profile editing is locked by a moderator</strong>
      <span className="muted">You can still view your profile, and you&apos;ll be able to edit it again once a moderator unlocks it.</span>
    </div>
  );
}
