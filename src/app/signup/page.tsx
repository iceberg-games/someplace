"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function SignupPage() {
  const [error, setError] = useState("");
  const [invite, setInvite] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get("invite")?.trim().toLowerCase() ?? "";
    if (inv) setInvite(inv);
  }, []);

  return (
    <Shell>
      <div className="card stack">
        <h2>Join Someplace</h2>
        {invite ? <p className="notice">Invited by <strong>@{invite}</strong></p> : null}
        <GoogleSignInButton mode="signup" invite={invite} onError={setError} />
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            try {
              await api("/api/auth/signup", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  username: form.get("username"),
                  displayName: form.get("displayName"),
                  password: form.get("password"),
                  invite: invite || undefined,
                }),
              });
              window.location.href = "/studio";
            } catch (err) {
              setError(err instanceof Error ? err.message : "Something went wrong");
            }
          }}
        >
          <input name="displayName" placeholder="Display name" />
          <input name="username" placeholder="Username (letters, numbers, _)" autoCapitalize="none" />
          <input name="password" type="password" placeholder="Password, 8+ characters" autoComplete="new-password" />
          {error ? <p className="danger">{error}</p> : null}
          <button className="btn primary" type="submit">Create account</button>
          <Link href="/login">Already have an account? Log in</Link>
        </form>
      </div>
    </Shell>
  );
}
