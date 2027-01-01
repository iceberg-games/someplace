"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function SavedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const load = () =>
    api("/api/saved")
      .then((d) => {
        setPosts(d.posts ?? []);
        setError("");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true));

  useEffect(() => {
    load();
  }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>🔖 Saved posts</h2>
        {error ? (
          <div className="card stack">
            <p className="muted" style={{ margin: 0 }}>{error}</p>
            <Link className="btn sm primary" href="/login" style={{ alignSelf: "flex-start" }}>Log in</Link>
          </div>
        ) : null}
        {loaded && !error && posts.length === 0 ? (
          <div className="card"><p className="muted" style={{ margin: 0 }}>Nothing saved yet. Tap 🔖 Save on any post to keep it here.</p></div>
        ) : null}
        {posts.map((p) => <PostCard key={p.id} post={p} onChange={load} />)}
      </div>
    </Shell>
  );
}
