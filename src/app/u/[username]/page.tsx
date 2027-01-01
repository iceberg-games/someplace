"use client";

import { useOwnerNewYearMakeover } from "@/lib/new-year-makeover";
import { ProfileSong } from "@/components/ProfileSong";
import { NewYearProfile } from "@/components/NewYearProfile";
import { NewYearProfileBanner } from "@/components/NewYearProfileBanner";
import { ProfilePersonalization } from "@/components/ProfilePersonalization";
import { ResetProfileButton } from "@/components/ResetProfileButton";
import { ProfileModerationControls } from "@/components/ProfileModerationControls";

import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CursorEffects } from "@/components/CursorEffects";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { ProfileShareButton } from "@/components/ProfileShareButton";
import { formatCount } from "@/lib/categories";
import { api, applyTheme } from "@/lib/client";
import {
  DEFAULT_CUSTOMIZATION,
  DEFAULT_WIDGETS,
  FRIEND_STICKERS,
  PROFILE_BADGES,
  mergeSections,
  themeCss,
  type ProfileCustomization,
  type ProfileSection,
  type ProfileWidgets,
  type Theme,
} from "@/lib/theme";

type Decoration = {
  id: string;
  kind: "sticker" | "note" | "theme";
  content: string;
  themeJson: Theme | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  author: { username: string; displayName: string; avatarId: string | null };
};

type Profile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isSample: boolean;
  isOwner?: boolean;
  isTester?: boolean;
  profileLocked?: boolean;
  isAdmin?: boolean;
  isFoundingMember?: boolean;
  memberNumber?: number | null;
  visitCount?: number;
  totalViews?: number;
  visitStreak?: number;
  uploadStreak?: number;
  earnedBadges?: { id: string; emoji: string; label: string }[];
  avatarId: string | null;
  bannerId: string | null;
  bannerKind: string | null;
  songId: string | null;
  backgroundMediaId: string | null;
  trailerId: string | null;
  featuredPostId: string | null;
  channelAccent: string;
  playlistTracks: { id: string; filename: string }[];
  widgets: ProfileWidgets;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  customization: ProfileCustomization;
  badges: string[];
  pinnedPostId: string | null;
  allowFriendDecorations: boolean;
  sections: ProfileSection[];
  topFriends: { username: string; displayName: string; avatarId: string | null }[];
  followerCount: number;
  followingCount: number;
  friendsCount: number;
  subscriberCount: number;
  following: boolean;
  subscribed: boolean;
  blocked: boolean;
  friendship: { status: "none" | "outgoing" | "incoming" | "friends"; requestId: string | null };
  decorations: Decoration[];
  playlists: { id: string; title: string; itemCount: number; coverMediaId: string | null }[];
  posts: Post[];
};

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [me, setMe] = useState<{ username: string; isAdmin: boolean; isOwner?: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [wallNote, setWallNote] = useState("");
  const [showDecorate, setShowDecorate] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const [clockText, setClockText] = useState("");
  const makeover = useOwnerNewYearMakeover(typeof username === "string" ? username : undefined);

  const load = () =>
    api(`/api/users/${username}`)
      .then((data) => {
        const p = data.profile as Profile;
        setProfile(p);
        const css = themeCss(
          p.channelAccent ? { ...p.theme, accent: p.channelAccent, button: p.channelAccent } : p.theme,
          p.customization,
        );
        applyTheme(css);
        if (p.isOwner && p.username.toLowerCase() === "spof" && p.theme.id === "owner-rainbow") {
          document.documentElement.dataset.ownerRainbow = "true";
        } else {
          delete document.documentElement.dataset.ownerRainbow;
        }
        document.documentElement.dataset.btnStyle = p.customization?.buttonStyle ?? "pill";
      })
      .catch(() => setProfile(null));

  useEffect(() => {
    return () => { delete document.documentElement.dataset.ownerRainbow; };
  }, [username]);

  useEffect(() => {
    load();
    api("/api/me").then((d) => setMe(d.user)).catch(() => {});
  }, [username]);

  useEffect(() => {
    const update = () => setClockText(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!profile) return <Shell><p className="muted">Loading channel...</p></Shell>;

  const isMe = me?.username === profile.username;
  const custom = { ...DEFAULT_CUSTOMIZATION, ...(profile.customization ?? {}) };
  const widgets = { ...DEFAULT_WIDGETS, ...(profile.widgets ?? {}) };
  const sections = mergeSections(profile.sections);
  const approvedDecs = profile.decorations.filter((d) => d.status === "approved");
  const stickers = approvedDecs.filter((d) => d.kind === "sticker");
  const notes = approvedDecs.filter((d) => d.kind === "note");
  const featuredPost = profile.featuredPostId ? profile.posts.find((p) => p.id === profile.featuredPostId) : null;
  const communityPosts = profile.posts.filter((p) => p.postType === "poll" || p.postType === "community");
  const allTracks = [
    ...(profile.songId ? [{ id: profile.songId, filename: "Channel Theme Song" }] : []),
    ...(profile.playlistTracks ?? []),
  ];
  const currentTrack = allTracks[trackIdx % Math.max(1, allTracks.length)];

  const surfaceStyle: React.CSSProperties = profile.backgroundMediaId
    ? {
        backgroundImage: `linear-gradient(color-mix(in srgb, var(--bg) 70%, transparent), color-mix(in srgb, var(--bg) 82%, transparent)), url(/api/media/${profile.backgroundMediaId})`,
      }
    : {};

  return (
    <Shell>
      <CursorEffects effect={custom.cursorEffect} />
      <div
        className={`profile-surface stack${profile.isOwner && profile.username.toLowerCase() === "spof" && profile.theme.id === "owner-rainbow" ? " owner-rainbow" : ""}`}
        data-bg-pattern={custom.bgPattern}
        data-card-style={custom.cardStyle}
        style={{ ...themeCss(profile.channelAccent ? { ...profile.theme, accent: profile.channelAccent, button: profile.channelAccent } : profile.theme, profile.customization), ...surfaceStyle, ...(makeover ? { backgroundImage: "none" } : {}) } as React.CSSProperties} data-new-year-makeover={makeover ? String(makeover.year) : undefined}
      >
        <ProfilePersonalization username={profile.username} hideScene={Boolean(makeover)} />
        {allTracks.length > 0 ? <ProfileSong songId={profile.songId || allTracks[0].id} username={profile.username} /> : null}
<NewYearProfileBanner username={profile.username}>
        {profile.bannerId ? (
          profile.bannerKind === "video" ? (
            <video className="banner" src={`/api/media/${profile.bannerId}`} autoPlay loop muted playsInline />
          ) : (
            <img className="banner" src={`/api/media/${profile.bannerId}`} alt="" />
          )
        ) : null}

</NewYearProfileBanner>

<NewYearProfile username={profile.username} isMe={isMe}>
        <div className="card stack">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="row profile-identity" style={{ alignItems: "center", flexWrap: "nowrap", flex: "1 1 220px", minWidth: 0 }}>
              <Avatar profileMakeover large username={profile.username} src={profile.avatarId ? "/api/media/" + profile.avatarId : null} frame={custom.avatarFrame} tester={Boolean(profile.isTester)} />
              <div style={{ minWidth: 0, flex: 1, overflowWrap: "anywhere" }}>
                <h2 className={custom.nameEffect !== "none" ? `name-${custom.nameEffect}` : ""}>
                  {profile.displayName}
                </h2>
                <div className="muted">@{profile.username}</div>
                {profile.isOwner ? <Link href="/settings" className="btn sm" style={{marginTop:6,display:"inline-flex"}}>⚙️ Settings & app icons</Link> : null}
                <div className="row" style={{ marginTop: 4, gap: 6 }}>
                  {profile.isOwner && !profile.badges.includes("owner") ? <span className="badge founding">👑 Owner</span> : null}
                  {profile.isFoundingMember ? <span className="badge founding">Founding #{profile.memberNumber}</span> : null}
                  {profile.isSample ? <span className="sample">Sample</span> : null}
                  {profile.badges.map((bid) => {
                    const b = PROFILE_BADGES.find((x) => x.id === bid);
                    if (!b || ((bid === "owner" || bid === "founder") && !(profile.isOwner && profile.username.toLowerCase() === "spof"))) return null;
                    return <span key={bid} className={"badge" + (bid === "owner" || bid === "founder" ? " owner-exclusive-badge" : "")}>{b.emoji} {b.label}</span>;
                  })}
                  {(profile.earnedBadges ?? []).map((eb) => (
                    <span key={eb.id} className="badge">{eb.emoji} {eb.label}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="row" style={{ gap: 6 }}>
              {!isMe ? <ProfileShareButton username={profile.username} /> : null}
              {isMe ? (
                <>
                  <Link className="btn sm primary" href="/studio">Customize Channel</Link>
                  <Link className="btn sm" href="/analytics">Analytics</Link>
                  <ProfileShareButton username={profile.username} />
                </>
              ) : me ? (
                <>
                  <button
                    className={`btn sm${profile.subscribed ? "" : " primary"}`}
                    type="button"
                    onClick={async () => {
                      const d = await api("/api/subscribe", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ username: profile.username }),
                      });
                      setProfile((prev) => prev ? { ...prev, subscribed: d.subscribed, subscriberCount: d.subscriberCount } : prev);
                    }}
                  >
                    {profile.subscribed ? "Subscribed ✓" : "Subscribe"}
                  </button>
                  {profile.friendship.status === "friends" ? (
                    <Link className="btn sm" href={`/chat?with=${encodeURIComponent(profile.username)}`}>Chat</Link>
                  ) : profile.friendship.status === "none" ? (
                    <button
                      className="btn sm"
                      type="button"
                      onClick={async () => {
                        await api("/api/friends", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ action: "request", username: profile.username }),
                        });
                        setNote("Friend request sent!");
                        load();
                      }}
                    >
                      Add friend
                    </button>
                  ) : null}
                  {profile.allowFriendDecorations ? (
                    <button className="btn sm" type="button" onClick={() => setShowDecorate((s) => !s)}>
                      ✨ Decorate
                    </button>
                  ) : null}
                  <button
                    className="btn sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/block", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ username: profile.username }),
                      });
                      load();
                    }}
                  >
                    {profile.blocked ? "Unblock" : "Block"}
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {(me?.isAdmin || me?.isOwner) && (me.isOwner || !(profile.isOwner || profile.username.toLowerCase() === "spof")) ? (
            <div className="row">
              <ProfileModerationControls id={profile.id} username={profile.username} locked={Boolean(profile.profileLocked)} onDone={() => load()} />
              <ResetProfileButton
                id={profile.id}
                username={profile.username}
                onDone={() => { setNote("Profile reset to default."); load(); }}
              />
            </div>
          ) : null}

          <div className="muted" style={{ fontSize: 13 }}>
            {formatCount(profile.subscriberCount)} subscribers · {formatCount(profile.totalViews ?? 0)} views · {profile.friendsCount} friends · {profile.visitCount ?? 0} visits
          </div>
          {note ? <p className="notice" style={{ margin: 0 }}>{note}</p> : null}

          {showDecorate ? (
            <div className="card stack" style={{ background: "var(--bg)" }}>
              <strong>Decorate @{profile.username}&apos;s profile</strong>
              <div className="row">
                {FRIEND_STICKERS.map((sticker) => (
                  <button
                    key={sticker}
                    className="btn sm"
                    type="button"
                    onClick={async () => {
                      await api("/api/decorations", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ username: profile.username, kind: "sticker", content: sticker }),
                      });
                      setNote("Sticker sent!");
                      setShowDecorate(false);
                      load();
                    }}
                  >
                    {sticker}
                  </button>
                ))}
              </div>
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!wallNote.trim()) return;
                  await api("/api/decorations", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ username: profile.username, kind: "note", content: wallNote.trim() }),
                  });
                  setWallNote("");
                  setNote("Guestbook note posted!");
                  setShowDecorate(false);
                  load();
                }}
              >
                <input value={wallNote} onChange={(e) => setWallNote(e.target.value)} placeholder="Leave a guestbook note..." style={{ flex: 1 }} />
                <button className="btn sm primary" type="submit">Post</button>
              </form>
            </div>
          ) : null}
        </div>
</NewYearProfile>

        {sections
          .filter((s) => s.visible)
          .map((sec) => {
            if (sec.id === "ticker" && profile.tickerText) {
              return (
                <div
                  key={sec.id}
                  className={`ticker fx-${custom.tickerEffect}${custom.tickerDirection === "right" ? " dir-right" : ""} ${profile.tickerFont}`}
                  style={{ ["--ticker-speed" as string]: `${profile.tickerSpeed}s`, color: profile.tickerColor || undefined }}
                >
                  {profile.isOwner && profile.username.toLowerCase() === "spof" && profile.theme.id === "owner-rainbow" ? (
                    <span aria-label={profile.tickerText}>
                      {Array.from({ length: 4 }, (_, j) => (
                        <span className="owner-ticker-phrase" aria-hidden="true" key={j}>
                          {Array.from(profile.tickerText).map((ch, k) => (
                            <span className="owner-ticker-letter" key={k} style={{ "--letter-index": (j % 2) * 20 + k } as React.CSSProperties}>{ch}</span>
                          ))}
                          &nbsp;&nbsp;
                        </span>
                      ))}
                    </span>
                  ) : <span>{profile.tickerText} &nbsp; ★ &nbsp; {profile.tickerText} &nbsp; ★ &nbsp;</span>}
                </div>
              );
            }

            if (sec.id === "widgets") {
              const hasAny = widgets.showClock || widgets.moodText || widgets.nowPlaying || widgets.showCounters;
              if (!hasAny) return null;
              return (
                <div key={sec.id} className="widget-grid">
                  {widgets.moodText ? (
                    <div className="widget-box">
                      <div className="muted" style={{ fontSize: 11 }}>MOOD</div>
                      <strong>{widgets.moodEmoji} {widgets.moodText}</strong>
                    </div>
                  ) : null}
                  {widgets.nowPlaying ? (
                    <div className="widget-box">
                      <div className="muted" style={{ fontSize: 11 }}>NOW PLAYING</div>
                      <strong>🎵 {widgets.nowPlaying}</strong>
                    </div>
                  ) : null}
                  {widgets.showClock ? (
                    <div className="widget-box">
                      <div className="muted" style={{ fontSize: 11 }}>{widgets.clockLabel.toUpperCase()}</div>
                      <strong>🕒 {clockText}</strong>
                    </div>
                  ) : null}
                  {widgets.showCounters ? (
                    <div className="widget-box">
                      <div className="muted" style={{ fontSize: 11 }}>STREAKS</div>
                      <strong>🔥 {profile.visitStreak ?? 0}d visit · ⚡ {profile.uploadStreak ?? 0}d upload</strong>
                    </div>
                  ) : null}
                </div>
              );
            }

            if (sec.id === "trailer" && profile.trailerId) {
              return (
                <div key={sec.id} className="card stack">
                  <h3>Channel Trailer</h3>
                  <video className="media" src={`/api/media/${profile.trailerId}`} controls playsInline />
                </div>
              );
            }

            if (sec.id === "featured" && featuredPost) {
              return (
                <div key={sec.id} className="stack">
                  <h3 style={{ paddingLeft: 4 }}>Featured Video</h3>
                  <PostCard post={featuredPost} onChange={load} />
                </div>
              );
            }

            if (sec.id === "bio" && profile.bio) {
              return (
                <div key={sec.id} className="card stack">
                  <h3>About</h3>
                  <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{profile.bio}</p>
                </div>
              );
            }

            if (sec.id === "song" && allTracks.length > 0 && currentTrack) {
              return (
                <div key={sec.id} className="card stack">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <strong>🎵 {currentTrack.filename} ({(trackIdx % allTracks.length) + 1}/{allTracks.length})</strong>
                    {allTracks.length > 1 ? (
                      <div className="row" style={{ gap: 6 }}>
                        <button className="btn sm" type="button" onClick={() => setTrackIdx((i) => (i - 1 + allTracks.length) % allTracks.length)}>⏮ Prev</button>
                        <button className="btn sm" type="button" onClick={() => setTrackIdx((i) => (i + 1) % allTracks.length)}>Next ⏭</button>
                      </div>
                    ) : null}
                  </div>
                  <audio key={currentTrack.id} src={`/api/media/${currentTrack.id}`} controls onEnded={() => { if (allTracks.length > 1) setTrackIdx((i) => (i + 1) % allTracks.length); }} />
                </div>
              );
            }

            if (sec.id === "playlists" && profile.playlists.length > 0) {
              return (
                <div key={sec.id} className="card stack">
                  <h3>Playlists</h3>
                  <div className="row">
                    {profile.playlists.map((pl) => (
                      <Link key={pl.id} href="/playlists" className="badge">
                        📺 {pl.title} ({pl.itemCount})
                      </Link>
                    ))}
                  </div>
                </div>
              );
            }

            if (sec.id === "community" && communityPosts.length > 0) {
              return (
                <div key={sec.id} className="stack">
                  <h3 style={{ paddingLeft: 4 }}>Community & Polls</h3>
                  {communityPosts.map((p) => <PostCard key={p.id} post={p} onChange={load} />)}
                </div>
              );
            }

            if (sec.id === "friends" && profile.topFriends.length > 0) {
              return (
                <div key={sec.id} className="card stack">
                  <h3>Top Friends</h3>
                  <div className="friends">
                    {profile.topFriends.map((f) => (
                      <Link key={f.username} href={`/u/${f.username}`} className="friend stack" style={{ alignItems: "center" }}>
                        <Avatar username={f.username} src={f.avatarId ? "/api/media/" + f.avatarId : null} />
                        <span>{f.displayName}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            }

            if (sec.id === "wall" && (stickers.length > 0 || notes.length > 0)) {
              return (
                <div key={sec.id} className="card stack">
                  <h3>Guestbook & Stickers</h3>
                  {stickers.length > 0 ? (
                    <div className="sticker-tray">
                      {stickers.map((s) => (
                        <span key={s.id} className="sticker-chip">{s.content} <small>@{s.author.username}</small></span>
                      ))}
                    </div>
                  ) : null}
                  {notes.map((n) => (
                    <div key={n.id} style={{ padding: "8px 10px", background: "var(--bg)", borderRadius: 10 }}>
                      <strong>@{n.author.username}:</strong> {n.content}
                    </div>
                  ))}
                </div>
              );
            }

            if (sec.id === "posts") {
              return (
                <div key={sec.id} className="stack">
                  <h3 style={{ paddingLeft: 4 }}>Videos & Posts ({profile.posts.length})</h3>
                  {profile.posts.length === 0 ? (
                    <div className="card"><p className="muted" style={{ margin: 0 }}>No posts yet.</p></div>
                  ) : null}
                  {profile.posts.map((post) => (
                    <PostCard key={post.id} post={post} onChange={load} isPinned={post.id === profile.pinnedPostId} />
                  ))}
                </div>
              );
            }

            return null;
          })}
      </div>
    </Shell>
  );
}
