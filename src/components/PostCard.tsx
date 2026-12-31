"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { REACTION_EMOJIS } from "@/lib/theme";
import { ModelViewer } from "./ModelViewer";

export type PostReaction = { emoji: string; count: number; reacted: boolean };

export type Post = {
  id: string;
  body: string;
  status: string;
  blockMessage: string | null;
  isSample: boolean;
  createdAt: string;
  gifUrl: string | null;
  likeCount: number;
  commentCount: number;
  liked: boolean;
  reactions?: PostReaction[];
  repostAuthor: string | null;
  author: { username: string; displayName: string; isSample: boolean; avatarId: string | null };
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
}: {
  post: Post;
  onChange?: () => void;
  isPinned?: boolean;
}) {
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);
  const [reactions, setReactions] = useState<PostReaction[]>(post.reactions ?? []);
  const [showReactPicker, setShowReactPicker] = useState(false);
  const [report, setReport] = useState("");
  const [note, setNote] = useState("");
  const [me, setMe] = useState<{ username: string; isAdmin: boolean } | null>(null);

  useEffect(() => {
    fetchMeOnce().then(setMe);
  }, []);

  const mine = me?.username === post.author.username;

  async function toggleReaction(emoji: string) {
    try {
      const data = await api(`/api/posts/${post.id}/react`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      setReactions(data.reactions ?? []);
      setShowReactPicker(false);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Sign in to react.");
    }
  }

  return (
    <article className="card stack">
      {isPinned ? <div className="badge" style={{ alignSelf: "flex-start" }}>📌 Pinned post</div> : null}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row">
          {post.author.avatarId ? <img className="avatar" src={`/api/media/${post.author.avatarId}`} alt="" /> : <div className="avatar" />}
          <div>
            <Link href={`/u/${post.author.username}`}><strong>{post.author.displayName}</strong></Link>
            <div className="muted">
              @{post.author.username} {post.author.isSample ? <span className="sample">Sample</span> : null}
            </div>
          </div>
        </div>
        {me?.isAdmin && !mine ? (
          <button
            className="btn sm danger-btn"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}`, { method: "DELETE" });
              setNote("Deleted by admin.");
              onChange?.();
            }}
          >
            Delete (Admin)
          </button>
        ) : null}
      </div>
      {post.repostAuthor ? <p className="muted">Reposted from @{post.repostAuthor}</p> : null}
      {post.status === "checking" ? <p className="notice">Checking your upload...</p> : null}
      {post.status !== "published" && post.status !== "checking" ? (
        <p className="danger">{post.blockMessage || "Waiting for review."}</p>
      ) : null}
      {post.body ? <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{post.body}</p> : null}
      {post.gifUrl ? <img className="media" src={post.gifUrl} alt="GIF" /> : null}
      {post.media.map((item) => (
        <div key={item.id} className="stack">
          {item.kind === "image" ? <img className="media" src={`/api/media/${item.id}`} alt="" /> : null}
          {item.kind === "video" ? <video className="media" src={`/api/media/${item.id}`} controls playsInline /> : null}
          {item.kind === "audio" ? <audio src={`/api/media/${item.id}`} controls /> : null}
          {item.kind === "model" ? <ModelViewer src={`/api/media/${item.id}`} filename={item.filename} /> : null}
          {item.allowDownload ? <a className="btn sm" href={`/api/media/${item.id}?download=1`}>Download</a> : null}
        </div>
      ))}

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
          ? REACTION_EMOJIS.map((emoji) => (
              <button key={emoji} type="button" className="react-pill" onClick={() => toggleReaction(emoji)}>
                {emoji}
              </button>
            ))
          : null}
      </div>

      <div className="row">
        <button
          className="btn sm"
          type="button"
          onClick={async () => {
            const data = await api(`/api/posts/${post.id}/like`, { method: "POST" });
            setLiked(data.liked);
            setLikes(data.likeCount);
          }}
        >
          {liked ? "Liked" : "Like"} · {likes}
        </button>
        <Link className="btn sm" href={`/post/${post.id}`}>Comments · {post.commentCount}</Link>
        <button
          className="btn sm"
          type="button"
          onClick={async () => {
            await api(`/api/posts/${post.id}/repost`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: "{}",
            });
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
      {note ? <p className="muted">{note}</p> : null}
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
    </article>
  );
}
