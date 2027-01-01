"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function SurpriseButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn sm surprise-btn"
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const d = await api("/api/surprise");
          if (d.id) router.push(`/post/${d.id}`);
        } catch {
          // ignore
        } finally {
          setBusy(false);
        }
      }}
    >
      🎲 Surprise me
    </button>
  );
}
