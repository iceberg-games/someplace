"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            ux_mode?: "popup" | "redirect";
            context?: "signin" | "signup" | "use";
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  mode = "signin",
  invite,
  onError,
}: {
  mode?: "signin" | "signup";
  invite?: string;
  onError?: (msg: string) => void;
}) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const btnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/google/config", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.enabled && data?.clientId) setClientId(String(data.clientId));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!clientId || !btnRef.current) return;

    const init = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      btnRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: "popup",
        context: mode,
        callback: async (response) => {
          if (!response.credential) return;
          setBusy(true);
          try {
            const res = await api("/api/auth/google", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ credential: response.credential, invite: invite || undefined }),
            });
            window.location.href = res.created ? "/studio" : "/home";
          } catch (err) {
            setBusy(false);
            onError?.(err instanceof Error ? err.message : "Google sign-in failed.");
          }
        },
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "filled_black",
        size: "large",
        shape: "pill",
        text: mode === "signup" ? "signup_with" : "signin_with",
        width: 280,
      });
    };

    if (window.google?.accounts?.id) {
      init();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", init);
      return () => existing.removeEventListener("load", init);
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", init);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", init);
  }, [clientId, mode, invite, onError]);

  if (!clientId) return null;

  return (
    <div className="stack" style={{ alignItems: "center" }}>
      <div ref={btnRef} />
      {busy ? <p className="muted">Signing in with Google...</p> : null}
    </div>
  );
}
