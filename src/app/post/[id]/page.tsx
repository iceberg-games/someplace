"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GifPicker, type GifChoice } from "@/components/GifPicker";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [viewer, setViewer] = useState<{ username: string; isAdmin: boolean } | null>(null);
  const [comments, setComments] = useState<{ id: string; body: string; username: string; gifUrl: string | null; isSample: boolean }[]>([]);
  const [gif, setGif] = useState<GifChoice | null>(null);
  const [error, setError] = useState("");

  const load = () =>
    api(`/api/posts/${id}`)
      .then((data) => {
        setPost(data.post);
        setViewer(data.viewer ?? null);
        setComments(data.comments);
      })
      .catch((err) => setError(err.message));

  useEffect(() => { load(); }, [id]);

  return (
    <Shell>
      <div className="stack">
        {error ? <p className="danger">{error}</p> : null}
        {post ? <PostCard post={post} onChange={load} /> : <p className="muted">Loading</p>}
        {post ? (
          <button
            className="btn sm"
            type="button"
            onClick={async () => {
              await api(`/api/posts/${post.id}/hide`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ hidden: true }),
              });
              window.location.href = "/discover";
            }}
          >
            Hide this post
          </button>
        ) : null}
        {comments.map((comment) => (
          <div key={comment.id} className="card stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div>
                <strong>@{comment.username}</strong> {comment.isSample ? <span className="sample">Sample</span> : null}
              </div>
              {viewer && (viewer.isAdmin || viewer.username === comment.username) ? (
                <button
                  className="btn sm danger-btn"
                  type="button"
                  onClick={async () => {
                    await api(`/api/comments/${comment.id}`, { method: "DELETE" });
                    load();
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
            {comment.body ? <p style={{ margin: 0 }}>{comment.body}</p> : null}
            {comment.gifUrl ? <img className="media" src={comment.gifUrl} alt="GIF" /> : null}
          </div>
        ))}
        <form
          className="card stack"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            await api(`/api/posts/${id}/comments`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ body: form.get("body"), gifUrl: gif?.url, gifPreview: gif?.preview }),
            });
            setGif(null);
            event.currentTarget.reset();
            load();
          }}
        >
          <textarea name="body" placeholder="Add a comment" />
          <GifPicker onPick={setGif} />
          {gif ? <img src={gif.preview} alt="" style={{ maxHeight: 120, objectFit: "contain" }} /> : null}
          <button className="btn primary" type="submit">Comment</button>
        </form>
      </div>
    </Shell>
  );
}
