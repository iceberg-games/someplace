"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api, applyTheme } from "@/lib/client";
import { themeCss, type Theme } from "@/lib/theme";

type Profile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isSample: boolean;
  blocked: boolean;
  avatarId: string | null;
  bannerId: string | null;
  songId: string | null;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  sections: { id: string; label: string; visible: boolean }[];
  topFriends: { username: string; displayName: string; avatarId: string | null }[];
  followerCount: number;
  followingCount: number;
  following: boolean;
  posts: Post[];
};

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [report, setReport] = useState("");
  const [note, setNote] = useState("");

  const load = () => api(`/api/users/${username}`).then((data) => {
    setProfile(data.profile);
    applyTheme(themeCss(data.profile.theme));
  });
  useEffect(() => { load(); }, [username]);

  if (!profile) return <Shell><p className="muted">Loading</p></Shell>;

  const section = (id: string) => profile.sections.find((item) => item.id === id)?.visible !== false;

  return (
    <Shell>
      <div className="stack">
        {profile.bannerId ? <img className="banner" src={`/api/media/${profile.bannerId}`} alt="" /> : <div className="banner" />}
        <div className="row">
          {profile.avatarId ? <img className="avatar" src={`/api/media/${profile.avatarId}`} alt="" /> : null}
          <div>
            <h2>{profile.displayName}</h2>
            <div className="muted">@{profile.username} {profile.isSample ? <span className="sample">Sample</span> : null}</div>
          </div>
        </div>
        <div className="row">
          <span>{profile.followerCount} followers</span>
          <span>{profile.followingCount} following</span>
          <button className="btn primary" type="button" onClick={async () => {
            await api("/api/follow", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: profile.username }) });
            load();
          }}>{profile.following ? "Following" : "Follow"}</button>
          <button className="btn" type="button" onClick={async () => {
            try {
              await api("/api/block", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: profile.username, blocked: !profile.blocked }) });
              setNote(profile.blocked ? "Unblocked." : "Blocked. Their posts are hidden from you.");
              load();
            } catch (error) {
              setNote(error instanceof Error ? error.message : "Something went wrong");
            }
          }}>{profile.blocked ? "Unblock" : "Block"}</button>
        </div>
        {note ? <p className="muted">{note}</p> : null}
        {profile.blocked ? <p className="notice">You blocked this account. Their posts stay hidden until you unblock them.</p> : null}
        {profile.sections.filter((item) => item.visible).map((item) => {
          if (item.id === "ticker" && profile.tickerText) {
            return (
              <div key={item.id} className={`ticker${profile.tickerFont === "pixel" ? " pixel" : ""}`} style={{ color: profile.tickerColor || undefined, ["--ticker-speed" as string]: `${profile.tickerSpeed}s` }}>
                <span>{profile.tickerText}   ·   {profile.tickerText}</span>
              </div>
            );
          }
          if (item.id === "bio") return <p key={item.id}>{profile.bio}</p>;
          if (item.id === "song" && profile.songId) return <audio key={item.id} src={`/api/media/${profile.songId}`} controls />;
          if (item.id === "friends") {
            return (
              <div key={item.id} className="friends">
                {profile.topFriends.map((friend) => (
                  <Link key={friend.username} className="friend" href={`/u/${friend.username}`}>
                    {friend.avatarId ? <img className="avatar" src={`/api/media/${friend.avatarId}`} alt="" /> : null}
                    <div>{friend.displayName}</div>
                  </Link>
                ))}
              </div>
            );
          }
          if (item.id === "posts") {
            return (
              <div key={item.id} className="stack">
                <div className="grid">
                  {profile.posts.map((post) => (
                    <Link key={post.id} href={`/post/${post.id}`}>
                      {post.media[0]?.kind === "image" ? <img src={`/api/media/${post.media[0].id}`} alt="" /> : <div className="card">{post.body.slice(0, 40) || post.media[0]?.kind || "Post"}</div>}
                    </Link>
                  ))}
                </div>
                {profile.posts.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
              </div>
            );
          }
          return null;
        })}
        {!section("posts") ? null : null}
        <form className="row" onSubmit={async (event) => {
          event.preventDefault();
          try {
            await api("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType: "profile", targetId: profile.id, reason: report }) });
            setReport("");
            setNote("Report sent.");
          } catch (error) {
            setNote(error instanceof Error ? error.message : "Something went wrong");
          }
        }}>
          <input value={report} onChange={(event) => setReport(event.target.value)} placeholder="Report this profile" />
          <button className="btn" type="submit">Report</button>
        </form>
      </div>
    </Shell>
  );
}
