"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type UserCard = {
  username: string;
  displayName: string;
  bio?: string;
  isSample?: boolean;
  avatarId?: string | null;
  isFoundingMember?: boolean;
};

export default function DiscoverPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<UserCard[]>([]);
  const [newMembers, setNewMembers] = useState<UserCard[]>([]);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [me, setMe] = useState<{ username: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = () => api("/api/feed?mode=discover").then((data) => setPosts(data.posts));
  useEffect(() => {
    load();
    api("/api/me").then((d) => setMe(d.user)).catch(() => {});
  }, []);
  useEffect(() => {
    api(`/api/users?q=${encodeURIComponent(q)}`).then((data) => {
      setUsers(data.users ?? []);
      if (!q) setNewMembers(data.newMembers ?? []);
    });
  }, [q]);

  async function addFriend(username: string) {
    try {
      await api("/api/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "request", username }),
      });
      setSent((prev) => ({ ...prev, [username]: true }));
    } catch {
      // ignore if not signed in
    }
  }

  return (
    <Shell>
      <div className="stack">
        <h2>Discover</h2>

        {me ? (
          <div className="card row" style={{ justifyContent: "space-between" }}>
            <div>
              <strong>Invite your friends to Someplace</strong>
              <div className="muted" style={{ fontSize: 13 }}>
                First 100 members earn the Founding Member badge.
              </div>
            </div>
            <button
              className="btn primary sm"
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/signup?invite=${encodeURIComponent(me.username)}`;
                navigator.clipboard?.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
            >
              {copied ? "Copied!" : "Copy invite link"}
            </button>
          </div>
        ) : null}

        {newMembers.length > 0 ? (
          <div className="card stack">
            <h3>New Here</h3>
            <div className="stack">
              {newMembers.filter((m) => m.username !== me?.username).slice(0, 6).map((member) => (
                <div key={member.username} className="row" style={{ justifyContent: "space-between" }}>
                  <Link className="row" href={`/u/${member.username}`}>
                    {member.avatarId ? <img className="avatar" src={`/api/media/${member.avatarId}`} alt="" /> : <div className="avatar" />}
                    <div>
                      <strong>{member.displayName}</strong>{" "}
                      {member.isFoundingMember ? <span className="badge founding">Founding</span> : null}
                      <div className="muted">@{member.username}</div>
                    </div>
                  </Link>
                  {me ? (
                    <button
                      className="btn sm"
                      type="button"
                      disabled={sent[member.username]}
                      onClick={() => addFriend(member.username)}
                    >
                      {sent[member.username] ? "Request sent" : "Add friend"}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Find people by name or @username" />
        <div className="row">
          {users.map((user) => (
            <Link key={user.username} className="btn sm" href={`/u/${user.username}`}>
              {user.displayName} {user.isSample ? "· Sample" : ""}
            </Link>
          ))}
        </div>

        {posts.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
      </div>
    </Shell>
  );
}
