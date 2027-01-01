"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { SurpriseButton } from "@/components/SurpriseButton";
import { CATEGORIES, formatDuration } from "@/lib/categories";
import { api } from "@/lib/client";

type HistoryItem = {
  postId: string;
  progressSec: number;
  durationSec: number;
  title: string;
  thumbnailId: string | null;
  username: string;
};

const TABS = [
  { id: "foryou", label: "For You" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "trending", label: "Trending" },
  { id: "following", label: "Following" },
  { id: "home", label: "All" },
] as const;

export default function HomePage() {
  const [tab, setTab] = useState<string>("foryou");
  const [category, setCategory] = useState<string>("All");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const load = (nextTab = tab, nextCat = category) => {
    setPosts(null);
    const params = new URLSearchParams({ tab: nextTab });
    if (nextCat !== "All") params.set("category", nextCat);
    api(`/api/feed?${params.toString()}`)
      .then((data) => setPosts(data.posts ?? []))
      .catch(() => setPosts([]));
  };

  useEffect(() => {
    load(tab, category);
  }, [tab, category]);

  useEffect(() => {
    api("/api/history")
      .then((d) => setHistory(d.items ?? []))
      .catch(() => {});
  }, []);

  return (
    <Shell>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Home</h2>
          <div className="row" style={{ gap: 6 }}>
            <SurpriseButton />
            <Link className="btn sm" href="/leaderboard">🏆 Top Creators</Link>
            <Link className="btn sm" href="/shorts">Shorts</Link>
            <Link className="btn sm primary" href="/compose">+ Upload</Link>
          </div>
        </div>

        <div className="chip-row">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip${tab === t.id ? " active" : ""}`}
              onClick={() => setTab(t.id)}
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

        {history.length > 0 ? (
          <div className="stack" style={{ gap: 8 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong style={{ fontSize: 14 }}>Continue watching</strong>
              <button
                className="btn sm"
                type="button"
                onClick={async () => {
                  await api("/api/history", { method: "DELETE" });
                  setHistory([]);
                }}
              >
                Clear
              </button>
            </div>
            <div className="cw-strip">
              {history.map((item) => {
                const pct = item.durationSec > 0 ? Math.min(100, Math.round((item.progressSec / item.durationSec) * 100)) : 20;
                return (
                  <Link key={item.postId} href={`/post/${item.postId}`} className="cw-card">
                    <div className="thumb-box" style={{ borderRadius: 0 }}>
                      {item.thumbnailId ? (
                        <img src={`/api/media/${item.thumbnailId}`} alt="" />
                      ) : (
                        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>▶</div>
                      )}
                      {item.durationSec > 0 ? <span className="thumb-dur">{formatDuration(item.durationSec)}</span> : null}
                    </div>
                    <div className="cw-progress"><i style={{ width: `${pct}%` }} /></div>
                    <div style={{ padding: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.title}
                      </div>
                      <div className="muted" style={{ fontSize: 11 }}>@{item.username}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}

        {!posts ? <p className="muted">Loading feed...</p> : null}
        {posts?.length === 0 ? (
          <div className="card stack">
            <h3>{tab === "subscriptions" ? "No subscriptions yet" : "Nothing here yet"}</h3>
            <p className="muted" style={{ margin: 0 }}>
              {tab === "subscriptions"
                ? "Subscribe to channels you like and their new uploads will show up right here."
                : "Try another category or upload something new!"}
            </p>
            <div className="row">
              <Link className="btn sm primary" href="/discover">Explore channels</Link>
              <Link className="btn sm" href="/compose">Upload</Link>
            </div>
          </div>
        ) : null}
        {posts?.map((post) => <PostCard key={post.id} post={post} onChange={() => load(tab, category)} />)}
      </div>
    </Shell>
  );
}
