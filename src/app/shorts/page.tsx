"use client";


import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { GameViolenceGate, useGameViolencePrefs } from "@/components/GameViolence";
import { formatCount } from "@/lib/categories";
import { api } from "@/lib/client";

export default function ShortsPage() {
  const [shorts, setShorts] = useState<Post[] | null>(null);
  const [muted, setMuted] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const gamePrefs = useGameViolencePrefs();
  useEffect(() => {
    if (gamePrefs.hide) setShorts((prev) => prev ? prev.filter((p) => !p.gameViolence) : prev);
  }, [gamePrefs.hide]);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    api("/api/feed?tab=shorts")
      .then((d) => setShorts(d.posts ?? []))
      .catch(() => setShorts([]));
  }, []);

  useEffect(() => {
    videoRefs.current.forEach((v, i) => {
      if (!v) return;
      v.muted = muted;
      if (i === activeIdx) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
    const current = shorts?.[activeIdx];
    if (current) {
      api(`/api/posts/${current.id}/view`, { method: "POST" }).catch(() => {});
    }
  }, [activeIdx, muted, shorts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!shorts?.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = Math.min(shorts.length - 1, activeIdx + 1);
        setActiveIdx(next);
        feedRef.current?.children[next]?.scrollIntoView({ behavior: "smooth" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = Math.max(0, activeIdx - 1);
        setActiveIdx(prev);
        feedRef.current?.children[prev]?.scrollIntoView({ behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIdx, shorts]);

  const handleScroll = () => {
    const el = feedRef.current;
    if (!el || !el.clientHeight) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIdx) setActiveIdx(idx);
  };

  return (
    <Shell>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Shorts</h2>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" type="button" onClick={() => setMuted((m) => !m)}>
              {muted ? "🔇 Unmute" : "🔊 Sound on"}
            </button>
            <Link className="btn sm primary" href="/compose">Upload Short</Link>
          </div>
        </div>

        {!shorts ? <p className="muted">Loading Shorts...</p> : null}
        {shorts?.length === 0 ? (
          <div className="card stack">
            <p className="muted" style={{ margin: 0 }}>
              No short videos yet! Upload any video under 60 seconds and it appears right here.
            </p>
            <Link className="btn primary" href="/compose">Upload the first Short</Link>
          </div>
        ) : null}

        {shorts && shorts.length > 0 ? (
          <div ref={feedRef} className="shorts-feed" onScroll={handleScroll}>
            {shorts.map((post, idx) => {
              const video = post.media.find((m) => m.kind === "video");
              if (!video) return null;
              return (
                <div key={post.id} className="short-slide">
                  <GameViolenceGate active={post.gameViolence} postId={post.id} short><div className="short-game-content">
                  <video
                    ref={(el) => { videoRefs.current[idx] = el; }}
                    src={`/api/media/${video.id}`}
                    poster={post.thumbnailId ? `/api/media/${post.thumbnailId}` : undefined}
                    playsInline
                    loop
                    muted={muted}
                    onClick={(e) => {
                      const v = e.currentTarget;
                      if (v.paused) v.play().catch(() => {});
                      else v.pause();
                    }}
                  />
                  </div></GameViolenceGate>
                  <div className="short-overlay stack" style={{ gap: 6 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <Avatar username={post.author.username} src={post.author.avatarId ? "/api/media/" + post.author.avatarId : null} size={40} />
                      <Link href={`/u/${post.author.username}`} style={{ fontWeight: 700 }}>
                        @{post.author.username}
                      </Link>
                      <button
                        className="btn sm primary"
                        type="button"
                        onClick={async () => {
                          const d = await api("/api/subscribe", {
                            method: "POST",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ username: post.author.username }),
                          });
                          setShorts((prev) =>
                            prev?.map((p) =>
                              p.author.username === post.author.username
                                ? { ...p, author: { ...p.author, subscribed: d.subscribed, subscriberCount: d.subscriberCount } }
                                : p,
                            ) ?? null,
                          );
                        }}
                      >
                        {post.author.subscribed ? "Subscribed" : "Subscribe"}
                      </button>
                    </div>
                    {post.title ? <strong>{post.title}</strong> : null}
                    {post.body ? <p style={{ margin: 0, fontSize: 14 }}>{post.body.slice(0, 120)}</p> : null}
                  </div>
                  <div className="short-actions">
                    <button
                      className="short-btn"
                      type="button"
                      onClick={async () => {
                        const d = await api(`/api/posts/${post.id}/like`, { method: "POST" });
                        setShorts((prev) =>
                          prev?.map((p) => (p.id === post.id ? { ...p, liked: d.liked, likeCount: d.likeCount } : p)) ?? null,
                        );
                      }}
                    >
                      <span>{post.liked ? "❤️" : "👍"}</span>
                      <span style={{ fontSize: 11 }}>{formatCount(post.likeCount)}</span>
                    </button>
                    <Link className="short-btn" href={`/post/${post.id}`}>
                      <span>💬</span>
                      <span style={{ fontSize: 11 }}>{formatCount(post.commentCount)}</span>
                    </Link>
                    <button
                      className="short-btn"
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/post/${post.id}`)}
                    >
                      <span>↗</span>
                      <span style={{ fontSize: 10 }}>Share</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
