"use client";

import { useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function SignupPage() {
  const [error, setError] = useState("");
  return (
    <Shell>
      <form className="card stack" onSubmit={async (event) => {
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
            }),
          });
          window.location.href = "/studio";
        } catch (err) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      }}>
        <h2>Join Someplace</h2>
        <input name="displayName" placeholder="Display name" />
        <input name="username" placeholder="Username" autoCapitalize="none" />
        <input name="password" type="password" placeholder="Password, 8+ characters" autoComplete="new-password" />
        {error ? <p className="danger">{error}</p> : null}
        <button className="btn primary" type="submit">Create account</button>
      </form>
    </Shell>
  );
}
