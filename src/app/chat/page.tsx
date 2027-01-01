"use client";

import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GifPicker, type GifChoice } from "@/components/GifPicker";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type Conversation = {
  id: string;
  username: string;
  displayName: string;
  avatarId: string | null;
  lastMessage: string | null;
  lastAt: string | null;
  unreadCount: number;
  online?: boolean;
};

type Message = {
  id: string;
  senderUsername: string;
  senderDisplayName: string;
  mine: boolean;
  body: string;
  gifUrl: string | null;
  createdAt: string;
};

const QUICK_EMOJIS = ["😀", "😂", "🔥", "✨", "💜", "👍", "🎉", "😎", "🙌", "🎮"];

export default function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [friendName, setFriendName] = useState<string>("");
  const [text, setText] = useState("");
  const [gif, setGif] = useState<GifChoice | null>(null);
  const [showGifs, setShowGifs] = useState(false);
  const [error, setError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const [friendOnline, setFriendOnline] = useState(false);
  const [friendTyping, setFriendTyping] = useState(false);
  const lastTypingSent = useRef(0);

  // Tell the friend we're typing, at most once every 3 seconds.
  const signalTyping = (username: string) => {
    const now = Date.now();
    if (!username || now - lastTypingSent.current < 3000) return;
    lastTypingSent.current = now;
    api(`/api/chat/${encodeURIComponent(username)}/typing`, { method: 'POST' }).catch(() => {});
  };

  useEffect(() => {
    api("/api/me").then((d) => setIsAdmin(Boolean(d.user?.isAdmin))).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const target = params.get("with")?.trim().toLowerCase() ?? "";
    if (target) setActive(target);
  }, []);

  const loadConversations = () =>
    api("/api/chat")
      .then((data) => {
        const list: Conversation[] = data.conversations ?? [];
        setConversations(list);
        setActive((prev) => prev || list[0]?.username || "");
        setError("");
      })
      .catch((err) => setError(err.message));

  const loadMessages = (username: string) => {
    if (!username) return;
    api(`/api/chat/${encodeURIComponent(username)}`)
      .then((data) => {
        setFriendName(data.friend?.displayName || username);
        setMessages(data.messages ?? []);
        setFriendOnline(Boolean(data.friend?.online));
        setFriendTyping(Boolean(data.friend?.typing));
        setError("");
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    loadConversations();
    const timer = setInterval(loadConversations, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!active) return;
    setFriendTyping(false);
    setFriendOnline(false);
    lastTypingSent.current = 0;
    loadMessages(active);
    const timer = setInterval(() => loadMessages(active), 3500);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!active || (!text.trim() && !gif)) return;
    try {
      await api(`/api/chat/${encodeURIComponent(active)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: text,
          gifUrl: gif?.url,
          gifPreview: gif?.preview,
        }),
      });
      setText("");
      setGif(null);
      setShowGifs(false);
      loadMessages(active);
      loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message.");
    }
  }

  return (
    <Shell>
      <div className="stack">
        <h2>Friends Chat</h2>
        {error ? <p className="danger">{error}</p> : null}

        {conversations.length === 0 ? (
          <div className="card stack">
            <p className="muted" style={{ margin: 0 }}>
              Chat is for accepted friends only. Send friend requests on{" "}
              <Link href="/discover" style={{ textDecoration: "underline" }}>Discover</Link> or check your{" "}
              <Link href="/notifications" style={{ textDecoration: "underline" }}>Inbox</Link>.
            </p>
          </div>
        ) : (
          <div className="chat-grid">
            <div className="card stack">
              <strong>Conversations</strong>
              {conversations.map((c) => (
                <button
                  key={c.username}
                  type="button"
                  className={`btn${active === c.username ? " primary" : ""}`}
                  style={{ justifyContent: "space-between", width: "100%" }}
                  onClick={() => setActive(c.username)}
                >
                  <span className="row" style={{ gap: 8, minWidth: 0, flexWrap: "nowrap" }}>
                    <Avatar username={c.username} src={c.avatarId ? "/api/media/" + c.avatarId : null} size={36} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.displayName}</span>
                    {c.online ? <span className="online-label" title="Online now"><span className="online-dot inline" aria-label="Online now" /></span> : null}
                  </span>
                  {c.unreadCount > 0 ? <span className="pill-count">{c.unreadCount}</span> : null}
                </button>
              ))}
            </div>

            <div className="card stack">
              {active ? (
                <>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <Link href={`/u/${active}`}>
                      <span style={{ marginRight: 8 }}><Avatar username={active} size={40} /></span><strong>{friendName || `@${active}`}</strong> <span className="muted">@{active}</span>
                      {friendOnline ? (
                        <span className="online-label"><span className="online-dot inline" aria-hidden="true" /> Online now</span>
                      ) : (
                        <span className="muted offline-label">Offline</span>
                      )}
                    </Link>
                  </div>

                  <div className="chat-log">
                    {messages.length === 0 ? <p className="muted">Say hi to @{active}!</p> : null}
                    {messages.map((m) => (
                      <div key={m.id} className={`msg-bubble${m.mine ? " mine" : ""}`}>
                        <div style={{ marginBottom: 6 }}><Avatar username={m.senderUsername} size={36} /></div>
                        {m.body ? <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.body}</p> : null}
                        {m.gifUrl ? (
                          <img src={m.gifUrl} alt="GIF" style={{ maxWidth: 220, borderRadius: 10, marginTop: 4 }} />
                        ) : null}
                        <div className="row" style={{ justifyContent: "space-between", marginTop: 4 }}>
                          <small className="muted" style={{ fontSize: 11 }}>
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </small>
                          {m.mine || isAdmin ? (
                            <button
                              type="button"
                              className="btn sm"
                              style={{ padding: "2px 6px", fontSize: 11 }}
                              onClick={async () => {
                                await api(`/api/chat/messages/${m.id}`, { method: "DELETE" });
                                loadMessages(active);
                              }}
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    {friendTyping ? (
                      <div className="typing-indicator" role="status" aria-live="polite">
                        <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
                        {friendName || `@${active}`} is typing…
                      </div>
                    ) : null}
                    <div ref={endRef} />
                  </div>

                  <div className="row">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className="react-pill"
                        onClick={() => setText((prev) => prev + em)}
                      >
                        {em}
                      </button>
                    ))}
                    <button type="button" className="btn sm" onClick={() => setShowGifs((s) => !s)}>
                      {showGifs ? "Hide GIFs" : "GIF"}
                    </button>
                  </div>

                  {gif ? (
                    <div className="row">
                      <img src={gif.preview} alt={gif.title} style={{ height: 56, borderRadius: 8 }} />
                      <button type="button" className="btn sm" onClick={() => setGif(null)}>Remove GIF</button>
                    </div>
                  ) : null}

                  {showGifs ? <GifPicker onPick={(picked) => { setGif(picked); setShowGifs(false); }} /> : null}

                  <form className="row" onSubmit={send}>
                    <input
                      value={text}
                      onChange={(event) => {
                        setText(event.target.value);
                        if (event.target.value.trim()) signalTyping(active);
                      }}
                      placeholder={`Message @${active}...`}
                    />
                    <button className="btn primary" type="submit">Send</button>
                  </form>
                </>
              ) : (
                <p className="muted">Pick a friend to start chatting.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
