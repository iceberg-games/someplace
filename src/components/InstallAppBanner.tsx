"use client";

import { useEffect, useState } from "react";

type DeferredPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallAppBanner() {
  const [deferred, setDeferred] = useState<DeferredPrompt | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setInstalled(true);
      return;
    }
    if (sessionStorage.getItem("someplace_pwa_dismissed") === "1") {
      setDismissed(true);
      return;
    }
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/i.test(ua)) setIsIos(true);

    const handler = (event: Event) => {
      event.preventDefault();
      setDeferred(event as DeferredPrompt);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (installed || dismissed || (!deferred && !isIos)) return null;

  return (
    <div className="card stack">
      <strong>Get the Someplace app</strong>
      {deferred ? (
        <>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Install Someplace on your home screen for fast app-style access.
          </p>
          <div className="row">
            <button
              className="btn primary sm"
              type="button"
              onClick={async () => {
                await deferred.prompt();
                await deferred.userChoice;
                setDeferred(null);
              }}
            >
              Install app
            </button>
            <button
              className="btn sm"
              type="button"
              onClick={() => {
                sessionStorage.setItem("someplace_pwa_dismissed", "1");
                setDismissed(true);
              }}
            >
              Later
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            On iPhone: tap <strong>Share</strong> in Safari, then <strong>Add to Home Screen</strong>.
          </p>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              sessionStorage.setItem("someplace_pwa_dismissed", "1");
              setDismissed(true);
            }}
          >
            Got it
          </button>
        </>
      )}
    </div>
  );
}
