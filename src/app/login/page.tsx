"use client";

import Link from "next/link";
import { useState } from "react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function LoginPage() {
  const [error, setError] = useState("");
  return (
    <Shell>
      <div className="card stack">
        <h2>Log in</h2>
        <GoogleSignInButton mode="signin" onError={setError} />
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            try {
              await api("/api/auth/login", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
              });
              window.location.href = "/home";
            } catch (err) {
              setError(err instanceof Error ? err.message : "Something went wrong");
            }
          }}
        >
          <input name="username" placeholder="Username" autoCapitalize="none" autoComplete="username" />
          <input name="password" type="password" placeholder="Password" autoComplete="current-password" />
          {error ? <p className="danger">{error}</p> : null}
          <button className="btn primary" type="submit">Log in</button>
          <Link href="/signup">Need an account?</Link>
        </form>
      </div>
    </Shell>
  );
}
