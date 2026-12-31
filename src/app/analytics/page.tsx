"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { formatCount } from "@/lib/categories";
import { api } from "@/lib/client";

type SeriesPoint = { day: string; count: number };
type AnalyticsData = {
  summary: {
    totalViews: number;
    totalLikes: number;
    totalDislikes: number;
    totalComments: number;
    subscribers: number;
    postCount: number;
  };
  series: { views: SeriesPoint[]; likes: SeriesPoint[]; subs: SeriesPoint[] };
  posts: { id: string; title: string; category: string; views: number; likes: number; dislikes: number; comments: number; createdAt: string }[];
};

function MiniBarChart({ data, label, color }: { data: SeriesPoint[]; label: string; color: string }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong>{label} (last 14 days)</strong>
        <span className="muted" style={{ fontSize: 12 }}>
          Total: {data.reduce((a, b) => a + b.count, 0)}
        </span>
      </div>
      <svg viewBox="0 0 280 90" style={{ width: "100%", height: 110, background: "var(--bg)", borderRadius: 10 }}>
        {data.map((d, i) => {
          const h = Math.max(3, Math.round((d.count / max) * 68));
          const x = 6 + i * 19.5;
          const y = 78 - h;
          return (
            <g key={d.day}>
              <rect x={x} y={y} width={13} height={h} rx={4} fill={color} opacity={d.count > 0 ? 0.95 : 0.25} />
              <title>{d.day}: {d.count}</title>
            </g>
          );
        })}
      </svg>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 11 }} >
        <span className="muted">{data[0]?.day}</span>
        <span className="muted">{data[data.length - 1]?.day}</span>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/analytics")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <Shell>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Creator Analytics</h2>
          <Link className="btn sm primary" href="/compose">+ Upload</Link>
        </div>
        {error ? <p className="danger">{error}</p> : null}
        {!data && !error ? <p className="muted">Loading your stats...</p> : null}

        {data ? (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="muted" style={{ fontSize: 12 }}>Total Views</span>
                <strong>{formatCount(data.summary.totalViews)}</strong>
              </div>
              <div className="kpi-card">
                <span className="muted" style={{ fontSize: 12 }}>Subscribers</span>
                <strong>{formatCount(data.summary.subscribers)}</strong>
              </div>
              <div className="kpi-card">
                <span className="muted" style={{ fontSize: 12 }}>Likes</span>
                <strong>{formatCount(data.summary.totalLikes)}</strong>
              </div>
              <div className="kpi-card">
                <span className="muted" style={{ fontSize: 12 }}>Comments</span>
                <strong>{formatCount(data.summary.totalComments)}</strong>
              </div>
            </div>

            <MiniBarChart data={data.series.views} label="Views" color="var(--accent)" />
            <MiniBarChart data={data.series.likes} label="Likes" color="#ff7eb3" />
            <MiniBarChart data={data.series.subs} label="New Subscribers" color="#59d9a8" />

            <div className="card stack">
              <h3>Your Posts Performance</h3>
              {data.posts.length === 0 ? <p className="muted" style={{ margin: 0 }}>Upload your first post to see analytics!</p> : null}
              {data.posts.map((p) => (
                <Link key={p.id} href={`/post/${p.id}`} className="row" style={{ justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong>{p.title}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>{p.category} · {new Date(p.createdAt).toLocaleDateString()}</div>
                  </div>
                  <div className="row" style={{ gap: 10, fontSize: 13 }}>
                    <span>👀 {p.views}</span>
                    <span>👍 {p.likes}</span>
                    <span>👎 {p.dislikes}</span>
                    <span>💬 {p.comments}</span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </Shell>
  );
}
