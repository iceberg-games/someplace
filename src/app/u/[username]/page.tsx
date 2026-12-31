"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CursorEffects } from "@/components/CursorEffects";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api, applyTheme } from "@/lib/client";
import {
  CURATED_STYLES,
  FRIEND_STICKERS,
  PROFILE_BADGES,
  themeCss,
  type ProfileCustomization,
  type Theme,
} from "@/lib/theme";

type Decoration = {
  id: string;
  kind: "sticker" | "note" | "theme";
  content: string;
  themeJson: Theme | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  author: { id: string; username: string; displayName: string; avatarId: string | null };
};

type Profile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isSample: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isFoundingMember: boolean;
  invitedBy: { username: string; displayName: string } | null;
  visitCount: number;
  blocked: boolean;
  avatarId: string | null;
  bannerId: string | null;
  bannerKind: string | null;
  songId: string | null;
  backgroundMediaId: string | null;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  customization: ProfileCustomization;
  badges: string[];
  pinnedPostId: string | null;
  allowFriendDecorations: boolean;
  sections: { id: string; label: string; visible: boolean }[];
  topFriends: { username: string; displayName: string; avatarId: string | null }[];
  followerCount: number;
  followingCount: number;
  friendsCount: number;
  following: boolean;
  friendship: { status: "none" | "outgoing" | "incoming" | "friends"; requestId: string | null };
  decorations: Decoration[];
  posts: Post[];
};

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [me, setMe] = useState<{ id: string; username: string; isAdmin: boolean } | null>(null);
  const [report, setReport] = useState("");
  const [note, setNote] = useState("");
  const [wallNote, setWallNote] = useState("");
  const [suggestThemeId, setSuggestThemeId] = useState(CURATED_STYLES[5].id);
  const [copied, setCopied] = useState(false);

  const load = () =>
    api(`/api/users/${username}`).then((data) => {
      setProfile(data.profile);
      applyTheme(themeCss(data.profile.theme, data.profile.customization));
    });

  useEffect(() => {
    load();
    api("/api/me").then((d) => setMe(d.user)).catch(() => {});
  }, [username]);

  if (!profile) return <Shell><p className="muted">Loading</p></Shell>;

  const isMine = me?.username === profile.username;
  const isFriend = profile.friendship.status === "friends";
  const pendingDecorations = profile.decorations.filter((d) => d.status === "pending");
  const approvedStickers = profile.decorations.filter((d) => d.status === "approved" && d.kind === "sticker");
  const approvedNotes = profile.decorations.filter((d) => d.status === "approved" && d.kind === "note");

  const tickerClasses = [
    "ticker",
    profile.tickerFont === "pixel" ? "pixel" : "",
    profile.tickerFont === "plex" ? "mono" : "",
    profile.customization.tickerDirection === "right" ? "dir-right" : "",
    profile.customization.tickerEffect !== "scroll" ? `fx-${profile.customization.tickerEffect}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const surfaceStyle: React.CSSProperties = profile.backgroundMediaId
    ? {
        backgroundImage: `linear-gradient(color-mix(in srgb, var(--bg) 72%, transparent), color-mix(in srgb, var(--bg) 82%, transparent)), url(/api/media/${profile.backgroundMediaId})`,
      }
    : {};

  return (
    <Shell>
      <CursorEffects effect={profile.customization.cursorEffect} />
      <div
        className="profile-surface stack"
        data-card-style={profile.customization.cardStyle}
        data-bg-pattern={profile.backgroundMediaId ? "none" : profile.customization.bgPattern}
        style={surfaceStyle}
      >
        {profile.bannerId ? (
          profile.bannerKind === "video" ? (
            <video className="banner" src={`/api/media/${profile.bannerId}`} autoPlay loop muted playsInline />
          ) : (
            <img className="banner" src={`/api/media/${profile.bannerId}`} alt="" />
          )
        ) : (
          <div className="banner" />
        )}

        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="row">
            {profile.avatarId ? <img className="avatar-lg" src={`/api/media/${profile.avatarId}`} alt="" /> : <div className="avatar-lg" />}
            <div>
              <div className="row" style={{ gap: 6 }}>
                <h2>{profile.displayName}</h2>
                {profile.isOwner ? <span className="badge founding">👑 Owner</span> : null}
                {profile.isFoundingMember ? <span className="badge founding">⭐ Founding Member</span> : null}
                {profile.isSample ? <span className="sample">Sample</span> : null}
              </div>
              <div className="muted">
                @{profile.username} · {profile.visitCount} profile views
                {profile.invitedBy ? (
                  <> · Invited by <Link href={`/u/${profile.invitedBy.username}`} style={{ textDecoration: "underline" }}>@{profile.invitedBy.username}</Link></>
                ) : null}
              </div>
            </div>
          </div>
          <div className="row">
            <button
              className="btn sm"
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Link copied!" : "Share profile"}
            </button>
            {isMine ? <Link className="btn primary sm" href="/studio">Edit style</Link> : null}
          </div>
        </div>

        {profile.badges.length > 0 ? (
          <div className="row">
            {profile.badges.map((id) => {
              const b = PROFILE_BADGES.find((item) => item.id === id);
              if (!b) return null;
              return <span key={id} className="badge">{b.emoji} {b.label}</span>;
            })}
          </div>
        ) : null}

        <div className="row">
          <span><strong>{profile.friendsCount}</strong> friends</span>
          <span><strong>{profile.followerCount}</strong> followers</span>
          <span><strong>{profile.followingCount}</strong> following</span>
          {!isMine ? (
            <>
              {profile.friendship.status === "none" ? (
                <button
                  className="btn primary sm"
                  type="button"
                  onClick={async () => {
                    try {
                      await api("/api/friends", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "request", username: profile.username }),
                      });
                      setNote("Friend request sent! They need to accept it first.");
                      load();
                    } catch (err) {
                      setNote(err instanceof Error ? err.message : "Sign in to add friends.");
                    }
                  }}
                >
                  Add friend
                </button>
              ) : null}
              {profile.friendship.status === "outgoing" ? (
                <button
                  className="btn sm"
                  type="button"
                  onClick={async () => {
                    await api("/api/friends", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "cancel", requestId: profile.friendship.requestId }),
                    });
                    setNote("Friend request canceled.");
                    load();
                  }}
                >
                  Request sent (Cancel)
                </button>
              ) : null}
              {profile.friendship.status === "incoming" ? (
                <>
                  <button
                    className="btn primary sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/friends", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "accept", requestId: profile.friendship.requestId }),
                      });
                      setNote("Friend request accepted! You can now chat and decorate each other's profiles.");
                      load();
                    }}
                  >
                    Accept friend
                  </button>
                  <button
                    className="btn sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/friends", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "decline", requestId: profile.friendship.requestId }),
                      });
                      load();
                    }}
                  >
                    Decline
                  </button>
                </>
              ) : null}
              {profile.friendship.status === "friends" ? (
                <>
                  <Link className="btn primary sm" href={`/chat?with=${encodeURIComponent(profile.username)}`}>
                    Chat
                  </Link>
                  <button
                    className="btn sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/friends", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "unfriend", username: profile.username }),
                      });
                      setNote("Unfriended.");
                      load();
                    }}
                  >
                    Unfriend
                  </button>
                </>
              ) : null}

              <button
                className="btn sm"
                type="button"
                onClick={async () => {
                  await api("/api/follow", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ username: profile.username }),
                  });
                  load();
                }}
              >
                {profile.following ? "Following" : "Follow"}
              </button>

              <button
                className="btn sm"
                type="button"
                onClick={async () => {
                  try {
                    await api("/api/block", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ username: profile.username, blocked: !profile.blocked }),
                    });
                    setNote(profile.blocked ? "Unblocked." : "Blocked. Their posts and chats are hidden.");
                    load();
                  } catch (error) {
                    setNote(error instanceof Error ? error.message : "Something went wrong");
                  }
                }}
              >
                {profile.blocked ? "Unblock" : "Block"}
              </button>

              {me?.isAdmin && !profile.isOwner ? (
                <>
                  <button
                    className="btn sm danger-btn"
                    type="button"
                    onClick={async () => {
                      await api("/api/admin", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "clear-profile", username: profile.username }),
                      });
                      setNote("Profile content cleared by admin.");
                      load();
                    }}
                  >
                    Clear profile (Admin)
                  </button>
                  <button
                    className="btn sm danger-btn"
                    type="button"
                    onClick={async () => {
                      await api("/api/admin", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "ban-user", username: profile.username, reason: "Banned from profile" }),
                      });
                      setNote("User banned.");
                      load();
                    }}
                  >
                    Ban user (Admin)
                  </button>
                </>
              ) : null}
            </>
          ) : null}
        </div>

        {note ? <p className="notice">{note}</p> : null}
        {profile.blocked ? <p className="notice">You blocked this account. Their posts stay hidden until you unblock them.</p> : null}

        {isMine && pendingDecorations.length > 0 ? (
          <div className="card stack">
            <strong>Pending decorations from your friends ({pendingDecorations.length})</strong>
            {pendingDecorations.map((dec) => (
              <div key={dec.id} className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  <strong>@{dec.author.username}</strong> ({dec.kind}): {dec.content}
                </span>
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
                        setNote("Applied your friend's theme!");
                        load();
                      }}
                    >
                      Approve & Apply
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
          </div>
        ) : null}

        {isFriend && !isMine && profile.allowFriendDecorations ? (
          <div className="card stack">
            <h3>Decorate @{profile.username}&apos;s profile</h3>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              They approve each sticker, wall note, or suggested theme before it appears.
            </p>
            <div>
              <strong style={{ fontSize: 13 }}>Drop a sticker:</strong>
              <div className="row" style={{ marginTop: 6 }}>
                {FRIEND_STICKERS.map((sticker) => (
                  <button
                    key={sticker}
                    type="button"
                    className="react-pill"
                    onClick={async () => {
                      await api("/api/decorations", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ username: profile.username, kind: "sticker", content: sticker }),
                      });
                      setNote(`Sent ${sticker} sticker to @${profile.username} for approval!`);
                    }}
                  >
                    {sticker}
                  </button>
                ))}
              </div>
            </div>
            <form
              className="row"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!wallNote.trim()) return;
                try {
                  await api("/api/decorations", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ username: profile.username, kind: "note", content: wallNote }),
                  });
                  setWallNote("");
                  setNote("Wall note sent for approval!");
                } catch (err) {
                  setNote(err instanceof Error ? err.message : "Could not send note.");
                }
              }}
            >
              <input value={wallNote} onChange={(e) => setWallNote(e.target.value)} placeholder="Leave a short wall note..." maxLength={200} />
              <button className="btn sm primary" type="submit">Send note</button>
            </form>
            <div className="row">
              <select value={suggestThemeId} onChange={(e) => setSuggestThemeId(e.target.value)} style={{ flex: 1 }}>
                {CURATED_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>Suggest theme: {style.name}</option>
                ))}
              </select>
              <button
                className="btn sm"
                type="button"
                onClick={async () => {
                  const chosen = CURATED_STYLES.find((s) => s.id === suggestThemeId) ?? CURATED_STYLES[0];
                  await api("/api/decorations", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                      username: profile.username,
                      kind: "theme",
                      content: `Try the ${chosen.name} theme!`,
                      theme: chosen,
                    }),
                  });
                  setNote(`Suggested ${chosen.name} theme to @${profile.username}!`);
                }}
              >
                Suggest theme
              </button>
            </div>
          </div>
        ) : null}

        {profile.sections.filter((item) => item.visible).map((item) => {
          if (item.id === "ticker" && profile.tickerText) {
            return (
              <div
                key={item.id}
                className={tickerClasses}
                style={{ color: profile.tickerColor || undefined, ["--ticker-speed" as string]: `${profile.tickerSpeed}s` }}
              >
                <span>{profile.tickerText}   ·   {profile.tickerText}</span>
              </div>
            );
          }
          if (item.id === "bio" && profile.bio) return <p key={item.id} className="card" style={{ margin: 0 }}>{profile.bio}</p>;
          if (item.id === "song" && profile.songId) {
            return (
              <div key={item.id} className="card stack">
                <strong>🎵 Profile song</strong>
                <audio src={`/api/media/${profile.songId}`} controls />
              </div>
            );
          }
          if (item.id === "friends" && profile.topFriends.length) {
            return (
              <div key={item.id} className="card stack">
                <h3>Top friends</h3>
                <div className="friends">
                  {profile.topFriends.map((friend) => (
                    <Link key={friend.username} className="friend stack" href={`/u/${friend.username}`}>
                      {friend.avatarId ? <img className="avatar" style={{ margin: "0 auto" }} src={`/api/media/${friend.avatarId}`} alt="" /> : <div className="avatar" style={{ margin: "0 auto" }} />}
                      <span>{friend.displayName}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          }
          if (item.id === "wall" && (approvedStickers.length > 0 || approvedNotes.length > 0)) {
            return (
              <div key={item.id} className="card stack">
                <h3>Friend stickers & wall</h3>
                {approvedStickers.length > 0 ? (
                  <div className="sticker-tray">
                    {approvedStickers.map((s) => (
                      <span key={s.id} className="sticker-chip">
                        {s.content}
                        <small>@{s.author.username}</small>
                        {isMine || me?.isAdmin ? (
                          <button
                            type="button"
                            className="btn sm"
                            style={{ padding: "1px 6px", fontSize: 11 }}
                            onClick={async () => {
                              await api("/api/decorations", {
                                method: "PATCH",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ id: s.id, action: "remove" }),
                              });
                              load();
                            }}
                          >
                            ×
                          </button>
                        ) : null}
                      </span>
                    ))}
                  </div>
                ) : null}
                {approvedNotes.map((n) => (
                  <div key={n.id} className="row" style={{ justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid var(--border)" }}>
                    <div>
                      <Link href={`/u/${n.author.username}`}><strong>@{n.author.username}</strong></Link>: {n.content}
                    </div>
                    {isMine || me?.isAdmin ? (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={async () => {
                          await api("/api/decorations", {
                            method: "PATCH",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ id: n.id, action: "remove" }),
                          });
                          load();
                        }}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            );
          }
          if (item.id === "posts") {
            return (
              <div key={item.id} className="stack">
                {profile.posts.map((post) => (
                  <PostCard key={post.id} post={post} onChange={load} isPinned={post.id === profile.pinnedPostId} />
                ))}
              </div>
            );
          }
          return null;
        })}

        {!isMine ? (
          <form
            className="row"
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                await api("/api/reports", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ targetType: "profile", targetId: profile.id, reason: report }),
                });
                setReport("");
                setNote("Report sent.");
              } catch (error) {
                setNote(error instanceof Error ? error.message : "Something went wrong");
              }
            }}
          >
            <input value={report} onChange={(event) => setReport(event.target.value)} placeholder="Report this profile" />
            <button className="btn sm" type="submit">Report</button>
          </form>
        ) : null}
      </div>
    </Shell>
  );
}
