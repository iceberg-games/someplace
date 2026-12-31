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

export default function NotificationsPage() {
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendItem[]>([]);
  const [decorations, setDecorations] = useState<PendingDec[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const load = () =>
    api("/api/friends")
      .then((data) => {
        setFriends(data.friends ?? []);
        setIncoming(data.incoming ?? []);
        setOutgoing(data.outgoing ?? []);
        setDecorations(data.pendingDecorations ?? []);
        setError("");
      })
      .catch((err) => setError(err.message));

  useEffect(() => { load(); }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>Inbox & Friends</h2>
        {error ? <p className="danger">{error}</p> : null}
        {note ? <p className="notice">{note}</p> : null}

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
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>@{dec.author.username} sent a {dec.kind}</strong>
              </div>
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
                    Approve & Apply Theme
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
                      setNote("Added to your profile!");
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
                      body: JSON.stringify({ id: dec.id, action: "remove" }),
                    });
                    load();
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="card stack">
          <h3>Your friends ({friends.length})</h3>
          {friends.length === 0 ? (
            <p className="muted">
              No friends yet. Head to <Link href="/discover" style={{ textDecoration: "underline" }}>Discover</Link> to meet people!
            </p>
          ) : null}
          {friends.map((friend) => (
            <div key={friend.id} className="row" style={{ justifyContent: "space-between" }}>
              <Link className="row" href={`/u/${friend.username}`}>
                {friend.avatarId ? <img className="avatar" src={`/api/media/${friend.avatarId}`} alt="" /> : <div className="avatar" />}
                <div>
                  <strong>{friend.displayName}</strong>
                  <div className="muted">@{friend.username}</div>
                </div>
              </Link>
              <div className="row">
                <Link className="btn primary sm" href={`/chat?with=${encodeURIComponent(friend.username)}`}>Chat</Link>
                <button
                  className="btn sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/friends", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "unfriend", username: friend.username }),
                    });
                    load();
                  }}
                >
                  Unfriend
                </button>
              </div>
            </div>
          ))}
        </section>

        {outgoing.length > 0 ? (
          <section className="card stack">
            <h3>Sent requests ({outgoing.length})</h3>
            {outgoing.map((req) => (
              <div key={req.id} className="row" style={{ justifyContent: "space-between" }}>
                <Link href={`/u/${req.username}`}>@{req.username} ({req.displayName})</Link>
                <button
                  className="btn sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/friends", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "cancel", requestId: req.id }),
                    });
                    load();
                  }}
                >
                  Cancel
                </button>
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </Shell>
  );
}
