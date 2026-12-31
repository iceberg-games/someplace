"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ResetProfileButton } from "@/components/ResetProfileButton";
import { ProfileModerationControls } from "@/components/ProfileModerationControls";
import { Avatar, refreshAvatars } from "@/components/Avatar";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type AdminData = {
  ipBanEnabled: boolean;
  isOwner: boolean;
  moderationLog?: Record<string, string>[];
  items: Record<string, string>[];
  reports: Record<string, string>[];
  posts: Record<string, string>[];
  comments: Record<string, string>[];
  messages: Record<string, string>[];
  decorations: Record<string, string>[];
  users: {
    id: string;
    username: string;
    display_name: string;
    google_email: string | null;
    is_admin: boolean;
    is_owner: boolean;
    is_tester: boolean;
    profile_locked: boolean;
    is_banned: boolean;
    ban_reason: string | null;
    is_sample: boolean;
  }[];
  bannedIps: {
    id: string;
    ip_address: string;
    user_agent: string | null;
    reason: string;
    username: string | null;
    created_at: string;
  }[];
};

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [claim, setClaim] = useState("");
  const [tab, setTab] = useState<"posts" | "users" | "chat" | "comments" | "decorations" | "queue" | "reports">("posts");

  const load = () =>
    api("/api/admin")
      .then((res: AdminData) => {
        setData(res);
        setError("");
      })
      .catch((err) => setError(err.message));

  useEffect(() => { load(); }, []);

  async function act(payload: Record<string, unknown>, msg: string) {
    try {
      await api("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNote(msg);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <Shell>
      <div className="stack">
        <h2>Owner & Admin Panel</h2>

        {!data ? (
          <div className="card stack">
            <p className="muted">
              Sign in with an owner Google account, or enter the admin claim code to unlock this panel.
            </p>
            <form
              className="row"
              onSubmit={async (event) => {
                event.preventDefault();
                await act({ action: "claim", claim }, "Admin access unlocked!");
              }}
            >
              <input value={claim} onChange={(event) => setClaim(event.target.value)} placeholder="Admin claim code" />
              <button className="btn primary" type="submit">Claim admin</button>
            </form>
            {error ? <p className="danger">{error}</p> : null}
          </div>
        ) : (
          <>
            <div className="card row" style={{ justifyContent: "space-between" }}>
              <div>
                <strong>{data.isOwner ? "👑 Owner Admin" : "Admin"}</strong>
                <div className="muted" style={{ fontSize: 13 }}>
                  Direct delete enabled for all posts, media, comments, chats, decorations, and profiles (no report needed).
                </div>
              </div>
              <span className="badge">
                IP Ban Enforcement: {data.ipBanEnabled ? "ON" : "OFF (IP_BAN_ENABLED=false)"}
              </span>
            </div>

            {note ? <p className="notice">{note}</p> : null}
            {error ? <p className="danger">{error}</p> : null}

            <div className="row">
              {(
                [
                  ["posts", `Posts (${data.posts.length})`],
                  ["users", `Users & Bans (${data.users.length})`],
                  ["comments", `Comments (${data.comments.length})`],
                  ["chat", `Chat (${data.messages.length})`],
                  ["decorations", `Decorations (${data.decorations.length})`],
                  ["queue", `Moderation (${data.items.length})`],
                  ["reports", `Reports (${data.reports.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`btn sm${tab === id ? " primary" : ""}`}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "posts" ? (
              <div className="stack">
                {data.posts.map((post) => (
                  <div key={post.id} className="card stack">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <div>
                        <Link href={`/post/${post.id}`}><strong>@{post.username}</strong></Link>{" "}
                        {post.media_kinds ? <span className="badge">{post.media_kinds}</span> : null}{" "}
                        <span className="muted">({post.status})</span>
                      </div>
                      <button
                        className="btn sm danger-btn"
                        type="button"
                        onClick={() => act({ action: "remove-post", id: post.id }, "Post deleted.")}
                      >
                        Delete post
                      </button>
                    </div>
                    {post.body ? <p style={{ margin: 0 }}>{post.body}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}

            {tab === "users" ? (
              <div className="stack">
                {data.users.map((u) => (
                  <div key={u.id} className="card row" style={{ justifyContent: "space-between" }}>
                    <div>
                      <Link href={`/u/${u.username}`}><strong>{u.display_name}</strong> (@{u.username})</Link>{" "}
                      {u.is_owner ? <span className="badge founding">Owner</span> : null}
                      {u.is_admin && !u.is_owner ? <span className="badge">Admin</span> : null}
                      {u.is_tester ? <span className="badge">Tester</span> : null}{" "}
                      {u.is_banned ? <span className="danger"> · BANNED ({u.ban_reason || "banned"})</span> : null}
                      {u.google_email ? <div className="muted" style={{ fontSize: 12 }}>{u.google_email}</div> : null}
                    </div>
                    <div className="row">
                      <Avatar username={u.username} size={40} />
                      <button
                        className="btn sm"
                        type="button"
                        onClick={async () => {
                          const grant = !u.is_tester;
                          try {
                            await api("/api/admin/profile-actions", {
                              method: "POST",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ action: grant ? "grant-tester" : "revoke-tester", id: u.id }),
                            });
                            setError("");
                            setNote((grant ? "Granted tester role to @" : "Revoked tester role from @") + u.username + ".");
                            refreshAvatars();
                            load();
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Action failed");
                          }
                        }}
                      >
                        {u.is_tester ? "Revoke tester" : "Grant tester"}
                      </button>
                      {u.is_owner && data.isOwner ? (
                        <ProfileModerationControls id={u.id} username={u.username} locked={Boolean(u.profile_locked)} onDone={() => load()} />
                      ) : null}
                      {u.is_owner && data.isOwner ? (
                        <ResetProfileButton id={u.id} username={u.username} onDone={() => { setNote("Reset @" + u.username + " to the default profile."); load(); }} />
                      ) : null}
                    </div>
                    {!u.is_owner ? (
                      <div className="row">
                        {(data.isOwner || u.username.toLowerCase() !== "spof") ? <ProfileModerationControls id={u.id} username={u.username} locked={Boolean(u.profile_locked)} onDone={() => load()} /> : null}
                        <ResetProfileButton id={u.id} username={u.username} onDone={() => { setNote("Reset @" + u.username + " to the default profile."); load(); }} />
                        {u.is_banned ? (
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() => act({ action: "unban-user", id: u.id }, `Unbanned @${u.username}.`) }
                          >
                            Unban
                          </button>
                        ) : (
                          <button
                            className="btn sm danger-btn"
                            type="button"
                            onClick={() =>
                              act(
                                { action: "ban-user", id: u.id, reason: "Banned by admin" },
                                `Banned @${u.username} and recorded recent session IPs.`,
                              )
                            }
                          >
                            Ban user
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                ))}
                <form
                  className="card stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || "grant-tester";
                    try {
                      await api("/api/admin/profile-actions", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action, username: String(form.get("testerUsername") ?? "") }),
                      });
                      setError("");
                      setNote(action === "grant-tester" ? "Tester role granted." : "Tester role revoked.");
                      refreshAvatars();
                      load();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Action failed");
                    }
                  }}
                >
                  <strong>Tester role by username</strong>
                  <input name="testerUsername" placeholder="Username" required />
                  <div className="row">
                    <button className="btn sm primary" type="submit" value="grant-tester">Grant tester</button>
                    <button className="btn sm" type="submit" value="revoke-tester">Revoke tester</button>
                  </div>
                </form>
                <details className="card" open>
                  <summary><strong>Moderation log</strong></summary>
                  <div className="stack" style={{ marginTop: 10 }}>
                    {(data.moderationLog ?? []).length === 0 ? <p className="muted">No profile moderation actions yet.</p> : null}
                    {(data.moderationLog ?? []).map((entry) => (
                      <div key={entry.id} style={{ fontSize: 13, borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                        <strong>@{entry.actor_username}</strong> → @{entry.target_username} · {entry.details}
                        <div className="muted">{new Date(entry.created_at).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                </details>
                {data.bannedIps.length > 0 ? (
                  <div className="card stack">
                    <h3>Recorded Banned IPs & Devices ({data.bannedIps.length})</h3>
                    <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                      Enforcement is currently <strong>{data.ipBanEnabled ? "ON" : "OFF"}</strong>.
                    </p>
                    {data.bannedIps.map((b) => (
                      <div key={b.id} style={{ fontSize: 13, borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                        <strong>{b.ip_address}</strong> · @{b.username || "unknown"} · {b.reason}
                        <div className="muted">{b.user_agent || "No device info"}</div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === "comments" ? (
              <div className="stack">
                {data.comments.map((c) => (
                  <div key={c.id} className="card row" style={{ justifyContent: "space-between" }}>
                    <div>
                      <strong>@{c.username}</strong>: {c.body}
                    </div>
                    <button
                      className="btn sm danger-btn"
                      type="button"
                      onClick={() => act({ action: "remove-comment", id: c.id }, "Comment deleted.")}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {tab === "chat" ? (
              <div className="stack">
                {data.messages.map((m) => (
                  <div key={m.id} className="card row" style={{ justifyContent: "space-between" }}>
                    <div>
                      <strong>@{m.sender} → @{m.receiver}</strong>: {m.body || "[GIF]"}
                    </div>
                    <button
                      className="btn sm danger-btn"
                      type="button"
                      onClick={() => act({ action: "remove-message", id: m.id }, "Chat message removed.")}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {tab === "decorations" ? (
              <div className="stack">
                {data.decorations.map((d) => (
                  <div key={d.id} className="card row" style={{ justifyContent: "space-between" }}>
                    <div>
                      <strong>@{d.author} → @{d.target}</strong> ({d.kind}, {d.status}): {d.content}
                    </div>
                    <button
                      className="btn sm danger-btn"
                      type="button"
                      onClick={() => act({ action: "remove-decoration", id: d.id }, "Decoration removed.")}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {tab === "queue" ? (
              <div className="stack">
                {data.items.map((item) => (
                  <div key={item.id} className="card stack">
                    <strong>@{item.username} · {item.kind} · {item.status === "flagged" ? "published, flagged for review" : item.status}</strong>
                    <p style={{ margin: 0 }}>{item.reason}</p>
                    <p className="muted" style={{ margin: 0 }}>Check one: {item.check_one || "—"} · Check two: {item.check_two || "—"}</p>
                    <div className="row">
                      <button className="btn primary sm" type="button" onClick={() => act({ action: "approve", id: item.id }, "Approved.")}>Approve</button>
                      <button className="btn sm danger-btn" type="button" onClick={() => act({ action: "remove", id: item.id }, "Removed.")}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {tab === "reports" ? (
              <div className="stack">
                {data.reports.map((report) => (
                  <div key={report.id} className="card stack">
                    <strong>@{report.username} reported a {report.target_type} ({report.status})</strong>
                    <p style={{ margin: 0 }}>{report.reason}</p>
                    <div className="row">
                      {report.target_type === "post" ? (
                        <button className="btn sm danger-btn" type="button" onClick={() => act({ action: "remove-post", id: report.target_id }, "Post deleted.")}>Delete post</button>
                      ) : null}
                      <button className="btn sm" type="button" onClick={() => act({ action: "close-report", id: report.id }, "Report closed.")}>Close</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </Shell>
  );
}
