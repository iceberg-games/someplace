"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type SuggestedUser = { username: string; displayName: string; avatarId: string | null; isFoundingMember?: boolean };

export default function HomePage() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [suggested, setSuggested] = useState<SuggestedUser[]>([]);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [me, setMe] = useState<{ username: string } | null>(null);

  const load = () => api("/api/feed").then((data) => setPosts(data.posts)).catch(() => setPosts([]));

  useEffect(() => {
    load();
    api("/api/me").then((d) => setMe(d.user)).catch(() => {});
    api("/api/users").then((d) => setSuggested((d.users ?? []).slice(0, 5))).catch(() => {});
  }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>Home</h2>
        {!posts ? <p className="muted">Loading</p> : null}
        {posts?.length === 0 ? (
          <div className="card stack">
            <h3>Welcome to Someplace</h3>
            <p className="muted" style={{ margin: 0 }}>
              Add friends to fill your Home feed, unlock private chat, and decorate each other&apos;s profiles.
            </p>
            <div className="stack">
              {suggested.filter((u) => u.username !== me?.username).map((u) => (
                <div key={u.username} className="row" style={{ justifyContent: "space-between" }}>
                  <Link className="row" href={`/u/${u.username}`}>
                    {u.avatarId ? <img className="avatar" src={`/api/media/${u.avatarId}`} alt="" /> : <div className="avatar" />}
                    <div>
                      <strong>{u.displayName}</strong>{" "}
                      {u.isFoundingMember ? <span className="badge founding">Founding</span> : null}
                      <div className="muted">@{u.username}</div>
                    </div>
                  </Link>
                  <button
                    className="btn sm primary"
                    type="button"
                    disabled={sent[u.username]}
                    onClick={async () => {
                      await api("/api/friends", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "request", username: u.username }),
                      });
                      setSent((prev) => ({ ...prev, [u.username]: true }));
                    }}
                  >
                    {sent[u.username] ? "Sent!" : "Add friend"}
                  </button>
                </div>
              ))}
            </div>
            <div className="row">
              <Link className="btn sm" href="/discover">Open Discover</Link>
              <Link className="btn sm" href="/studio">Customize your profile</Link>
            </div>
          </div>
        ) : null}
        {posts?.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
      </div>
    </Shell>
  );
}
