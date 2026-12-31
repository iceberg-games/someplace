"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type FriendItem = { id: string; username: string; displayName: string; avatarId: string | null; createdAt?: string };
type PendingDec = {
  id: string;
  kind: "sticker" | "note" | "theme";
  content: string;
  createdAt: string;
  author: { username: string; displayName: string; avatarId: string | null };
};
type ActivityNotif = {
  id: string;
  kind: string;
  postId: string | null;
  message: string;
  read: boolean;
  createdAt: string;
  actorUsername: string | null;
  actorAvatarId: string | null;
};

export default function NotificationsPage() {
  const [activity, setActivity] = useState<ActivityNotif[]>([]);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendItem[]>([]);
  const [decorations, setDecorations] = useState<PendingDec[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const load = () => {
    Promise.all([
      api("/api/notifications").catch(() => ({ notifications: [] })),
      api("/api/friends"),
    ])
      .then(([notifData, friendData]) => {
        setActivity(notifData.notifications ?? []);
        setFriends(friendData.friends ?? []);
        setIncoming(friendData.incoming ?? []);
        setOutgoing(friendData.outgoing ?? []);
        setDecorations(friendData.pendingDecorations ?? []);
        setError("");
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => { load(); }, []);

  const unreadCount = activity.filter((a) => !a.read).length;

  return (
    <Shell>
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Inbox & Activity</h2>
          {unreadCount > 0 ? (
            <button
              className="btn sm primary"
              type="button"
              onClick={async () => {
                await api("/api/notifications", { method: "POST" });
                load();
              }}
            >
              Mark all read ({unreadCount})
            </button>
          ) : null}
        </div>
        {error ? <p className="danger">{error}</p> : null}
        {note ? <p className="notice">{note}</p> : null}

        <section className="card stack">
          <h3>Channel & Activity Alerts ({activity.length})</h3>
          {activity.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              New uploads from channels you subscribe to, replies, likes, and new subscribers will show up here.
            </p>
          ) : null}
          {activity.map((n) => (
            <div
              key={n.id}
              className="row"
              style={{
                justifyContent: "space-between",
                padding: "8px 10px",
                borderRadius: 12,
                background: n.read ? "transparent" : "color-mix(in srgb, var(--accent) 12%, var(--bg))",
              }}
            >
              <div className="row">
                {n.actorAvatarId ? (
                  <img className="avatar" style={{ width: 34, height: 34 }} src={`/api/media/${n.actorAvatarId}`} alt="" />
                ) : (
                  <div className="avatar" style={{ width: 34, height: 34 }} />
                )}
                <div>
                  <div>{n.message}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{new Date(n.createdAt).toLocaleString()}</div>
                </div>
              </div>
              {n.postId ? (
                <Link className="btn sm" href={`/post/${n.postId}`}>Open</Link>
              ) : n.actorUsername ? (
                <Link className="btn sm" href={`/u/${n.actorUsername}`}>Channel</Link>
              ) : null}
            </div>
          ))}
        </section>

        <section className="card stack">
          <h3>Friend requests ({incoming.length})</h3>
          {incoming.length === 0 ? <p className="muted">No incoming friend requests right now.</p> : null}
          {incoming.map((req) => (
            <div key={req.id} className="row" style={{ justifyContent: "space-between" }}>
              <Link className="row" href={`/u/${req.username}`}>
                {req.avatarId ? <img className="avatar" src={`/api/media/${req.avatarId}`} alt="" /> : <div className="avatar" />}
                <div>
                  <strong>{req.displayName}</strong>
                  <div className="muted">@{req.username}</div>
                </div>
              </Link>
              <div className="row">
                <button
                  className="btn primary sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/friends", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "accept", requestId: req.id }),
                    });
                    setNote(`You and @${req.username} are now friends!`);
                    load();
                  }}
                >
                  Accept
                </button>
                <button
                  className="btn sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/friends", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "decline", requestId: req.id }),
                    });
                    load();
                  }}
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="card stack">
          <h3>Pending profile decorations ({decorations.length})</h3>
          {decorations.length === 0 ? <p className="muted">No pending stickers, wall notes, or theme suggestions.</p> : null}
          {decorations.map((dec) => (
            <div key={dec.id} className="card stack">
              <strong>@{dec.author.username} sent a {dec.kind}</strong>
              <p style={{ margin: 0 }}>{dec.content}</p>
              <div className="row">
                {dec.kind === "theme" ? (
                  <button
                    className="btn primary sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/decorations", {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ id: dec.id, action: "apply-theme" }),
                      });
                      setNote("Applied your friend's suggested theme!");
                      load();
                    }}
                  >
                    Apply theme
                  </button>
                ) : (
                  <button
                    className="btn primary sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/decorations", {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ id: dec.id, action: "approve" }),
                      });
                      setNote("Approved on your profile!");
                      load();
                    }}
                  >
                    Approve
                  </button>
                )}
                <button
                  className="btn sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/decorations", {
                      method: "PATCH",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ id: dec.id, action: "reject" }),
                    });
                    load();
                  }}
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="card stack">
          <h3>Your friends ({friends.length})</h3>
          {friends.length === 0 ? <p className="muted">Add friends from Discover or anyone&apos;s channel.</p> : null}
          {friends.map((f) => (
            <div key={f.username} className="row" style={{ justifyContent: "space-between" }}>
              <Link className="row" href={`/u/${f.username}`}>
                {f.avatarId ? <img className="avatar" src={`/api/media/${f.avatarId}`} alt="" /> : <div className="avatar" />}
                <div>
                  <strong>{f.displayName}</strong>
                  <div className="muted">@{f.username}</div>
                </div>
              </Link>
              <Link className="btn sm primary" href={`/chat?with=${encodeURIComponent(f.username)}`}>Chat</Link>
            </div>
          ))}
        </section>

        {outgoing.length > 0 ? (
          <section className="card stack">
            <h3>Sent friend requests ({outgoing.length})</h3>
            {outgoing.map((req) => (
              <div key={req.id} className="row" style={{ justifyContent: "space-between" }}>
                <Link href={`/u/${req.username}`}>@{req.username}</Link>
                <span className="muted">Pending</span>
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </Shell>
  );
}
