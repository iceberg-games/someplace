"use client";

import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { SurpriseButton } from "@/components/SurpriseButton";
import { CATEGORIES, formatCount } from "@/lib/categories";
import { api } from "@/lib/client";

type UserItem = {
  username: string;
  displayName: string;
  bio: string;
  isSample: boolean;
  avatarId: string | null;
  subscriberCount: number;
};

const TYPES = [
  { id: "all", label: "All" },
  { id: "video", label: "Videos" },
  { id: "users", label: "Channels" },
  { id: "gif", label: "GIFs" },
  { id: "audio", label: "Audio" },
  { id: "model", label: "3D" },
] as const;

function DiscoverContent() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [type, setType] = useState(sp.get("type") ?? "all");
  const [category, setCategory] = useState(sp.get("category") ?? "All");
  const [tag, setTag] = useState(sp.get("tag") ?? "");
  const [users, setUsers] = useState<UserItem[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (type !== "all") params.set("type", type);
    if (category !== "All") params.set("category", category);
    if (tag.trim()) params.set("tag", tag.trim());
    api(`/api/search?${params.toString()}`)
      .then((d) => {
        setUsers(d.users ?? []);
        setPosts(d.posts ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [q, type, category, tag]);

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>Search & Explore</h2>
        <div className="row" style={{ gap: 6 }}>
          <SurpriseButton />
          <Link className="btn sm" href="/leaderboard">🏆 Top Creators</Link>
        </div>
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search videos, channels, tags, audio, 3D models..."
      />

      <div className="chip-row">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`chip${type === t.id ? " active" : ""}`}
            onClick={() => setType(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="chip-row">
        {["All", ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            className={`chip${category === cat ? " active" : ""}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {tag ? (
        <div className="row">
          <span className="badge">Filtering by #{tag}</span>
          <button className="btn sm" type="button" onClick={() => setTag("")}>Clear tag</button>
        </div>
      ) : null}

      {users.length > 0 && (type === "all" || type === "users") ? (
        <div className="card stack">
          <h3>Channels</h3>
          {users.slice(0, type === "users" ? 24 : 6).map((u) => (
            <Link key={u.username} className="row" href={`/u/${u.username}`} style={{ justifyContent: "space-between" }}>
              <div className="row">
                <Avatar username={u.username} src={u.avatarId ? "/api/media/" + u.avatarId : null} />
                <div>
                  <strong>{u.displayName}</strong> {u.isSample ? <span className="sample">Sample</span> : null}
                  <div className="muted" style={{ fontSize: 13 }}>
                    @{u.username} · {formatCount(u.subscriberCount)} subscribers
                  </div>
                </div>
              </div>
              <span className="btn sm">View</span>
            </Link>
          ))}
        </div>
      ) : null}

      {loading ? <p className="muted">Searching...</p> : null}
      {!loading && posts.length === 0 && users.length === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>No matches found. Try another search or filter.</p></div>
      ) : null}
      {posts.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Shell>
      <Suspense fallback={<p className="muted">Loading search...</p>}>
        <DiscoverContent />
      </Suspense>
    </Shell>
  );
}
