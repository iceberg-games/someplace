"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Shell } from "@/components/Shell";
import { formatCount } from "@/lib/categories";
import { api } from "@/lib/client";

type Creator = {
  rank: number;
  username: string;
  displayName: string;
  avatarId: string | null;
  subscribers: number;
  subscribersWeek: number;
  likesWeek: number;
  postsWeek: number;
  online: boolean;
};

const MEDALS = ["🥇", "🥈", "🥉"];

export default function LeaderboardPage() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/leaderboard").then((d) => setCreators(d.creators ?? [])).catch((e) => setError(e.message));
  }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>🏆 Top Creators</h2>
        <p className="muted" style={{ margin: 0 }}>Ranked by new subscribers and likes this week.</p>
        {error ? <p className="danger">{error}</p> : null}
        <div className="card stack">
          {creators.map((c) => (
            <Link key={c.username} href={`/u/${c.username}`} className={"row leaderboard-row" + (c.rank <= 3 ? " top" : "")}>
              <span className="leaderboard-rank">{MEDALS[c.rank - 1] ?? "#" + c.rank}</span>
              <Avatar username={c.username} src={c.avatarId ? "/api/media/" + c.avatarId : null} size={44} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{c.displayName}</strong>
                <span className="muted" style={{ display: "block", fontSize: 13 }}>@{c.username}</span>
              </span>
              <span className="muted" style={{ fontSize: 13, textAlign: "right" }}>
                +{formatCount(c.subscribersWeek)} subs · {formatCount(c.likesWeek)} likes this week
                <span style={{ display: "block" }}>{formatCount(c.subscribers)} subscribers total</span>
              </span>
            </Link>
          ))}
          {creators.length === 0 && !error ? <p className="muted" style={{ margin: 0 }}>No creators yet.</p> : null}
        </div>
      </div>
    </Shell>
  );
}
