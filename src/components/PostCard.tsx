"use client";

import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCount, formatDuration } from "@/lib/categories";
import { api } from "@/lib/client";
import { REACTION_EMOJIS } from "@/lib/theme";
import { ModelViewer } from "./ModelViewer";
import { DoubleTapLike } from "./DoubleTapLike";
import { Premiere } from "./Premiere";
import { PostBackground } from "./PostBackground";
import { GameViolenceGate } from "./GameViolence";
import { MentionText } from "./MentionText";

export type PostReaction = { emoji: string; count: number; reacted: boolean };

export type Post = {
  id: string;
  title?: string;
  body: string;
  category?: string;
  tags?: string[];
  postType?: string;
  pollOptions?: string[];
  pollCounts?: number[];
  myPollVote?: number | null;
  thumbnailId?: string | null;
  durationSec?: number | null;
  isShort?: boolean;
  viewCount?: number;
  scheduledFor?: string | null;
  status: string;
  blockMessage: string | null;
  isSample: boolean;
  createdAt: string;
  gifUrl: string | null;
  likeCount: number;
  dislikeCount?: number;
  commentCount: number;
  liked: boolean;
  disliked?: boolean;
  reactions?: PostReaction[];
  repostAuthor: string | null;
  saved?: boolean;
  gameViolence?: boolean;
  author: {
    username: string;
    displayName: string;
    isSample: boolean;
    avatarId: string | null;
    subscriberCount?: number;
    subscribed?: boolean;
    customReactions?: string[];
  };
  media: { id: string; kind: string; mime: string; filename: string; allowDownload: boolean }[];
};

let meCache: Promise<{ username: string; isAdmin: boolean } | null> | null = null;
function fetchMeOnce() {
  if (!meCache) {
    meCache = api("/api/me")
      .then((data) => data.user ?? null)
      .catch(() => null);
    setTimeout(() => { meCache = null; }, 5000);
  }
  return meCache;
}

export function PostCard({
  post,
  onChange,
  isPinned = false,
  compactVideo = true,
}: {
  post: Post;
  onChange?: () => void;
  isPinned?: boolean;
  compactVideo?: boolean;
}) {
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);
  const [disliked, setDisliked] = useState(Boolean(post.disliked));
  const [dislikes, setDislikes] = useState(post.dislikeCount ?? 0);
  const [reactions, setReactions] = useState<PostReaction[]>(post.reactions ?? []);
  const [pollCounts, setPollCounts] = useState<number[]>(post.pollCounts ?? []);
  const [myPollVote, setMyPollVote] = useState<number | null>(post.myPollVote ?? null);
  const [showReactPicker, setShowReactPicker] = useState(false);
  const [report, setReport] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(Boolean(post.saved));
  const [me, setMe] = useState<{ username: string; isAdmin: boolean } | null>(null);

  useEffect(() => {
    fetchMeOnce().then(setMe);
  }, []);

  const mine = me && (me.username === post.author.username || me.isAdmin);
  const reactionChoices =
    post.author.customReactions && post.author.customReactions.length > 0
      ? post.author.customReactions
      : REACTION_EMOJIS;
  const firstVideo = post.media.find((m) => m.kind === "video");
  const totalVotes = pollCounts.reduce((a, b) => a + b, 0);

  async function doubleTapLike() {
    if (liked) return;
    try {
      const data = await api("/api/posts/" + post.id + "/like", { method: "POST" });
      setLiked(data.liked);
      setLikes(data.likeCount);
      setDisliked(data.disliked ?? false);
      setDislikes(data.dislikeCount ?? dislikes);
    } catch {
      setNote("Sign in to like posts.");
    }
  }

  async function toggleReaction(emoji: string) {
    try {
      const data = await api(`/api/posts/${post.id}/react`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      setReactions(data.reactions ?? []);
      setShowReactPicker(false);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Sign in to react.");
    }
  }

  async function votePoll(idx: number) {
    try {
      const data = await api(`/api/posts/${post.id}/vote`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ optionIndex: idx }),
      });
      setPollCounts(data.pollCounts ?? []);
      setMyPollVote(data.myPollVote ?? idx);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Sign in to vote.");
    }
  }

  return (
    <article className="card stack" data-personal-post={post.id}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <Link className="row" href={`/u/${post.author.username}`}>
          <Avatar username={post.author.username} src={post.author.avatarId ? "/api/media/" + post.author.avatarId : null} />
          <div>
            <strong>{post.author.displayName}</strong>{" "}
            {isPinned ? <span className="badge">📌 Pinned</span> : null}
            {post.category && post.category !== "Other" ? (
              <Link className="badge" href={`/discover?category=${encodeURIComponent(post.category)}`}>
                {post.category}
              </Link>
            ) : null}
            {post.isSample ? <span className="sample">Sample</span> : null}
            <div className="muted" style={{ fontSize: 13 }}>
              @{post.author.username} · {formatCount(post.viewCount ?? 0)} views · {new Date(post.createdAt).toLocaleDateString()}
            </div>
          </div>
        </Link>
        {me?.isAdmin && me.username !== post.author.username ? (
          <button
            className="btn sm danger-btn"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}`, { method: "DELETE" });
              setNote("Removed by admin.");
              onChange?.();
            }}
          >
            Admin Delete
          </button>
        ) : null}
      </div>

      {post.repostAuthor ? <p className="muted" style={{ margin: 0 }}>Reposted from @{post.repostAuthor}</p> : null}
      {post.status === "draft" ? (
        <div className="row notice" style={{ justifyContent: "space-between" }}>
          <span>Draft — only visible to you</span>
          <button
            className="btn sm primary"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}/publish`, { method: "POST" });
              onChange?.();
            }}
          >
            Publish now
          </button>
        </div>
      ) : null}
      {post.status === "scheduled" ? (
        <div className="row notice" style={{ justifyContent: "space-between" }}>
          <span>Scheduled for {post.scheduledFor ? new Date(post.scheduledFor).toLocaleString() : "later"} {firstVideo?<Premiere postId={post.id} compact/>:null}</span>
          <button
            className="btn sm primary"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}/publish`, { method: "POST" });
              onChange?.();
            }}
          >
            Publish now
          </button>
        </div>
      ) : null}
      {post.status === "checking" ? <p className="notice">Checking your upload...</p> : null}
      {post.status !== "published" && post.status !== "checking" && post.status !== "draft" && post.status !== "scheduled" ? (
        <p className="danger">{post.blockMessage || "Waiting for review."}</p>
      ) : null}

      <GameViolenceGate active={post.gameViolence} postId={post.id}>
      <div className="stack">
      {post.title ? (
        <Link href={`/post/${post.id}`}>
          <h3 style={{ margin: 0 }}>{post.title}</h3>
        </Link>
      ) : null}

      {firstVideo && compactVideo ? (
        <DoubleTapLike onLike={doubleTapLike}>
        <Link href={`/post/${post.id}`} className="thumb-box">
          {post.thumbnailId ? (
            <img src={`/api/media/${post.thumbnailId}`} alt={post.title || "Video thumbnail"} />
          ) : (
            <video src={`/api/media/${firstVideo.id}`} muted playsInline preload="metadata" />
          )}
          <div className="thumb-play">▶</div>
          {post.isShort ? <span className="thumb-short-badge">SHORT</span> : null}
          {post.durationSec ? <span className="thumb-dur">{formatDuration(post.durationSec)}</span> : null}
        </Link>
        </DoubleTapLike>
      ) : null}

      {post.body ? <p style={{ margin: 0, whiteSpace: "pre-wrap" }}><MentionText text={post.body} /></p> : null}

      {post.tags && post.tags.length > 0 ? (
        <div className="row" style={{ gap: 6 }}>
          {post.tags.map((tag) => (
            <Link key={tag} className="muted" style={{ fontSize: 13 }} href={`/discover?tag=${encodeURIComponent(tag)}`}>
              #{tag}
            </Link>
          ))}
        </div>
      ) : null}

      {post.pollOptions && post.pollOptions.length > 0 ? (
        <div className="stack" style={{ gap: 8 }}>
          {post.pollOptions.map((opt, idx) => {
            const count = pollCounts[idx] ?? 0;
            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
            return (
              <button
                key={idx}
                type="button"
                className={`poll-opt${myPollVote === idx ? " voted" : ""}`}
                onClick={() => votePoll(idx)}
              >
                <div className="poll-bar" style={{ width: `${myPollVote !== null ? pct : 0}%` }} />
                <div className="poll-label">
                  <span>{myPollVote === idx ? "✓ " : ""}{opt}</span>
                  {myPollVote !== null ? <span className="muted">{pct}% ({count})</span> : null}
                </div>
              </button>
            );
          })}
          <span className="muted" style={{ fontSize: 12 }}>{totalVotes} {totalVotes === 1 ? "vote" : "votes"}</span>
        </div>
      ) : null}

      {post.gifUrl ? <DoubleTapLike onLike={doubleTapLike}><img className="media" src={post.gifUrl} alt="GIF" /></DoubleTapLike> : null}
      {post.media
        .filter((item) => !(compactVideo && firstVideo && item.id === firstVideo.id))
        .map((item) => (
          <div key={item.id} className="stack">
            {item.kind === "image" ? <DoubleTapLike onLike={doubleTapLike}><img className="media" src={`/api/media/${item.id}`} alt="" /></DoubleTapLike> : null}
            {item.kind === "video" ? <DoubleTapLike onLike={doubleTapLike}><video className="media" src={`/api/media/${item.id}`} controls playsInline /></DoubleTapLike> : null}
            {item.kind === "audio" ? <audio src={`/api/media/${item.id}`} controls /> : null}
            {item.kind === "model" ? <ModelViewer src={`/api/media/${item.id}`} filename={item.filename} /> : null}
            {item.allowDownload ? <a className="btn sm" href={`/api/media/${item.id}?download=1`}>Download</a> : null}
          </div>
        ))}
      </div>
      </GameViolenceGate>


      <div className="react-bar">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            className={`react-pill${r.reacted ? " active" : ""}`}
            onClick={() => toggleReaction(r.emoji)}
          >
            {r.emoji} {r.count}
          </button>
        ))}
        <button
          type="button"
          className="react-pill"
          onClick={() => setShowReactPicker((s) => !s)}
          title="Add reaction"
        >
          + 😊
        </button>
        {showReactPicker
          ? reactionChoices.map((emoji) => (
              <button key={emoji} type="button" className="react-pill" onClick={() => toggleReaction(emoji)}>
                {emoji}
              </button>
            ))
          : null}
      </div>

      <div className="row">
        <button
          className={`btn sm${liked ? " primary" : ""}`}
          type="button"
          onClick={async () => {
            const data = await api(`/api/posts/${post.id}/like`, { method: "POST" });
            setLiked(data.liked);
            setLikes(data.likeCount);
            setDisliked(data.disliked ?? false);
            setDislikes(data.dislikeCount ?? dislikes);
          }}
        >
          👍 {likes}
        </button>
        <button
          className={`btn sm${disliked ? " primary" : ""}`}
          type="button"
          onClick={async () => {
            const data = await api(`/api/posts/${post.id}/dislike`, { method: "POST" });
            setDisliked(data.disliked);
            setDislikes(data.dislikeCount);
            setLiked(data.liked ?? false);
            setLikes(data.likeCount ?? likes);
          }}
        >
          👎 {dislikes}
        </button>
        <Link className="btn sm" href={`/post/${post.id}`}>💬 {post.commentCount}</Link>
        {me ? (
          <button
            className="btn sm"
            type="button"
            onClick={async () => {
              const data = await api("/api/playlists", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ action: "watch-later", postId: post.id }),
              });
              setNote(data.saved ? "Saved to Watch Later." : "Removed from Watch Later.");
            }}
          >
            🕒 Later
          </button>
        ) : null}
        {me ? (
          <button
            className={"btn sm" + (saved ? " primary" : "")}
            type="button"
            onClick={async () => {
              try {
                const data = await api("/api/posts/" + post.id + "/save", { method: "POST" });
                setSaved(Boolean(data.saved));
                setNote(data.saved ? "Saved! Find it on your Saved page." : "Removed from Saved.");
                onChange?.();
              } catch (error) {
                setNote(error instanceof Error ? error.message : "Sign in to save posts.");
              }
            }}
          >
            {saved ? "🔖 Saved" : "🔖 Save"}
          </button>
        ) : null}
        <button
          className="btn sm"
          type="button"
          onClick={() => {
            const url = `${window.location.origin}/post/${post.id}`;
            navigator.clipboard?.writeText(url);
            setNote("Link copied!");
          }}
        >
          Share
        </button>
        <button
          className="btn sm"
          type="button"
          onClick={async () => {
            await api(`/api/posts/${post.id}/repost`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: "{}",
            });
            setNote("Reposted!");
            onChange?.();
          }}
        >
          Repost
        </button>
        {me && !mine ? (
          <button
            className="btn sm"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}/hide`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ hidden: true }),
              });
              setNote("Hidden from your feed and profile views.");
              onChange?.();
            }}
          >
            Hide
          </button>
        ) : null}
        {mine ? (
          <button
            className="btn sm"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}`, { method: "DELETE" });
              setNote("Post removed.");
              onChange?.();
            }}
          >
            Remove
          </button>
        ) : null}
      </div>
      {note ? <p className="muted" style={{ margin: 0 }}>{note}</p> : null}
      <form
        className="row"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await api("/api/reports", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ targetType: "post", targetId: post.id, reason: report }),
            });
            setReport("");
            setNote("Report sent.");
          } catch (error) {
            setNote(error instanceof Error ? error.message : "Something went wrong");
          }
        }}
      >
        <input value={report} onChange={(event) => setReport(event.target.value)} placeholder="Report this post" />
        <button className="btn sm" type="submit">Report</button>
      </form>
      {me?.username === post.author.username ? <PostBackground postId={post.id} /> : null}
    </article>
  );
}
