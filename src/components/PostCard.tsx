"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { ModelViewer } from "./ModelViewer";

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
  repostAuthor: string | null;
  author: { username: string; displayName: string; isSample: boolean; avatarId: string | null };
  media: { id: string; kind: string; mime: string; filename: string; allowDownload: boolean }[];
};

export function PostCard({ post, onChange }: { post: Post; onChange?: () => void }) {
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);
  const [report, setReport] = useState("");
  const [note, setNote] = useState("");
  const [me, setMe] = useState<{ username: string; isAdmin: boolean } | null>(null);

  useEffect(() => {
    api("/api/me").then((data) => setMe(data.user)).catch(() => setMe(null));
  }, []);

  const mine = me?.username === post.author.username;

  return (
    <article className="card stack">
      <div className="row">
        {post.author.avatarId ? <img className="avatar" src={`/api/media/${post.author.avatarId}`} alt="" /> : <div className="avatar" />}
        <div>
          <Link href={`/u/${post.author.username}`}><strong>{post.author.displayName}</strong></Link>
          <div className="muted">@{post.author.username} {post.author.isSample ? <span className="sample">Sample</span> : null}</div>
        </div>
      </div>
      {post.repostAuthor ? <p className="muted">Reposted from @{post.repostAuthor}</p> : null}
      {post.status === "checking" ? <p className="notice">Checking your upload...</p> : null}
      {post.status !== "published" && post.status !== "checking" ? <p className="danger">{post.blockMessage || "Waiting for review."}</p> : null}
      {post.body ? <p>{post.body}</p> : null}
      {post.gifUrl ? <img className="media" src={post.gifUrl} alt="GIF" /> : null}
      {post.media.map((item) => (
        <div key={item.id} className="stack">
          {item.kind === "image" ? <img className="media" src={`/api/media/${item.id}`} alt="" /> : null}
          {item.kind === "video" ? <video className="media" src={`/api/media/${item.id}`} controls playsInline /> : null}
          {item.kind === "audio" ? <audio src={`/api/media/${item.id}`} controls /> : null}
          {item.kind === "model" ? <ModelViewer src={`/api/media/${item.id}`} filename={item.filename} /> : null}
          {item.allowDownload ? <a className="btn" href={`/api/media/${item.id}?download=1`}>Download</a> : null}
        </div>
      ))}
      <div className="row">
        <button className="btn" type="button" onClick={async () => {
          const data = await api(`/api/posts/${post.id}/like`, { method: "POST" });
          setLiked(data.liked);
          setLikes(data.likeCount);
        }}>{liked ? "Liked" : "Like"} · {likes}</button>
        <Link className="btn" href={`/post/${post.id}`}>Comments · {post.commentCount}</Link>
        <button className="btn" type="button" onClick={async () => {
          await api(`/api/posts/${post.id}/repost`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
          onChange?.();
        }}>Repost</button>
        {me && !mine ? (
          <button className="btn" type="button" onClick={async () => {
            await api(`/api/posts/${post.id}/hide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: true }) });
            setNote("Hidden from your feed and profile views.");
            onChange?.();
          }}>Hide</button>
        ) : null}
        {mine || me?.isAdmin ? (
          <button className="btn" type="button" onClick={async () => {
            await api(`/api/posts/${post.id}`, { method: "DELETE" });
            setNote("Post removed.");
            onChange?.();
          }}>Remove</button>
        ) : null}
      </div>
      {note ? <p className="muted">{note}</p> : null}
      <form className="row" onSubmit={async (event) => {
        event.preventDefault();
        try {
          await api("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType: "post", targetId: post.id, reason: report }) });
          setReport("");
          setNote("Report sent.");
        } catch (error) {
          setNote(error instanceof Error ? error.message : "Something went wrong");
        }
      }}>
        <input value={report} onChange={(event) => setReport(event.target.value)} placeholder="Report this post" />
        <button className="btn" type="submit">Report</button>
      </form>
    </article>
  );
}
