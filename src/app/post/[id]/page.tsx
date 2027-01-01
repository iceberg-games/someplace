"use client";

import { Avatar } from "@/components/Avatar";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GifPicker, type GifChoice } from "@/components/GifPicker";
import { ModelViewer } from "@/components/ModelViewer";
import { DoubleTapLike } from "@/components/DoubleTapLike";
import { GameViolenceGate, useGameViolencePrefs } from "@/components/GameViolence";
import { MentionText } from "@/components/MentionText";
import { type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { VideoPlayer } from "@/components/VideoPlayer";
import { Premiere } from "@/components/Premiere";
import { formatCount, formatDuration } from "@/lib/categories";
import { api } from "@/lib/client";

type CommentItem = {
  id: string;
  parentId: string | null;
  isPinned: boolean;
  body: string;
  username: string;
  displayName: string;
  avatarId: string | null;
  gifUrl: string | null;
  isSample: boolean;
  reactions?: { emoji: string; count: number; reacted: boolean }[];
  createdAt: string;
};

type PlaylistChoice = { id: string; title: string; isWatchLater: boolean };

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [viewer, setViewer] = useState<{ id: string; username: string; isAdmin: boolean } | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [related, setRelated] = useState<Post[]>([]);
  const [resumeSec, setResumeSec] = useState(0);
  const [theater, setTheater] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [gif, setGif] = useState<GifChoice | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistChoice[]>([]);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [newPlName, setNewPlName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const viewedRef = useRef(false);

  const load = () =>
    api(`/api/posts/${id}`)
      .then((data) => {
        setPost(data.post);
        setViewer(data.viewer ?? null);
        setComments(data.comments ?? []);
        setRelated(data.related ?? []);
        setResumeSec(data.resumeSec ?? 0);
      })
      .catch((err) => setError(err.message));

  useEffect(() => {
    load();
    viewedRef.current = false;
  }, [id]);

  useEffect(() => {
    if (!post || viewedRef.current) return;
    viewedRef.current = true;
    api(`/api/posts/${post.id}/view`, { method: "POST" })
      .then((d) => {
        if (typeof d.viewCount === "number") {
          setPost((prev) => (prev ? { ...prev, viewCount: d.viewCount } : prev));
        }
      })
      .catch(() => {});
  }, [post?.id]);

  const openPlaylists = async () => {
    if (!showPlaylistMenu) {
      const data = await api("/api/playlists").catch(() => ({ playlists: [] }));
      setPlaylists(data.playlists ?? []);
    }
    setShowPlaylistMenu((s) => !s);
  };

  async function doubleTapLike() {
    if (!post || post.liked) return;
    try {
      const d = await api(`/api/posts/${post.id}/like`, { method: "POST" });
      setPost((prev) =>
        prev ? { ...prev, liked: d.liked, likeCount: d.likeCount, disliked: d.disliked, dislikeCount: d.dislikeCount } : prev,
      );
    } catch {
      setNote("Sign in to like posts.");
    }
  }

  async function reactToComment(commentId: string, emoji: string) {
    try {
      await api(`/api/comments/${commentId}/react`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Sign in to react.");
    }
  }

  const isAuthor = Boolean(viewer && post && (viewer.username === post.author.username || viewer.isAdmin));
  const firstVideo = post?.media.find((m) => m.kind === "video");
  const topComments = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, CommentItem[]>();
  for (const c of comments) {
    if (c.parentId) {
      const arr = repliesByParent.get(c.parentId) ?? [];
      arr.push(c);
      repliesByParent.set(c.parentId, arr);
    }
  }

  return (
    <Shell>
      <div className="stack">
        {error ? <p className="danger">{error}</p> : null}
        {!post && !error ? <p className="muted">Loading...</p> : null}
        {!post && error && id ? <Premiere postId={id} onReady={()=>{setError("");void load();}}/> : null}

        {post ? (
          <>
            {firstVideo && post.status === "scheduled" ? <Premiere postId={post.id} owner onReady={()=>void load()}/> : null}
            {firstVideo ? <GameViolenceGate active={post.gameViolence} postId={post.id}>
            {firstVideo ? (
              <DoubleTapLike onLike={doubleTapLike}>
              <VideoPlayer
                src={`/api/media/${firstVideo.id}`}
                poster={post.thumbnailId ? `/api/media/${post.thumbnailId}` : null}
                postId={post.id}
                resumeSec={resumeSec}
                extras
                description={post.body ?? ""}
                comments={comments}
                title={post.title ?? ""}
                theater={theater}
                onToggleTheater={() => setTheater((t) => !t)}
              />
              </DoubleTapLike>
            ) : null}

            </GameViolenceGate> : null}

            <div className="card stack" data-personal-post={post.id}>
              {post.title ? <h2 style={{ margin: 0 }}>{post.title}</h2> : null}
              <div className="muted" style={{ fontSize: 13 }}>
                {formatCount(post.viewCount ?? 0)} views · {new Date(post.createdAt).toLocaleString()}
                {post.category && post.category !== "Other" ? ` · ${post.category}` : ""}
                {post.isShort ? " · Short" : ""}
              </div>

              <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <Link className="row" href={`/u/${post.author.username}`}>
                  <Avatar username={post.author.username} src={post.author.avatarId ? "/api/media/" + post.author.avatarId : null} />
                  <div>
                    <strong>{post.author.displayName}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      @{post.author.username} · {formatCount(post.author.subscriberCount ?? 0)} subscribers
                    </div>
                  </div>
                </Link>
                {viewer && viewer.username !== post.author.username ? (
                  <button
                    className={`btn sm${post.author.subscribed ? "" : " primary"}`}
                    type="button"
                    onClick={async () => {
                      const d = await api("/api/subscribe", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ username: post.author.username }),
                      });
                      setPost((prev) =>
                        prev
                          ? {
                              ...prev,
                              author: {
                                ...prev.author,
                                subscribed: d.subscribed,
                                subscriberCount: d.subscriberCount,
                              },
                            }
                          : prev,
                      );
                    }}
                  >
                    {post.author.subscribed ? "Subscribed ✓" : "Subscribe"}
                  </button>
                ) : null}
              </div>

              <div className="row">
                <button
                  className={`btn sm${post.liked ? " primary" : ""}`}
                  type="button"
                  onClick={async () => {
                    const d = await api(`/api/posts/${post.id}/like`, { method: "POST" });
                    setPost((prev) =>
                      prev
                        ? { ...prev, liked: d.liked, likeCount: d.likeCount, disliked: d.disliked, dislikeCount: d.dislikeCount }
                        : prev,
                    );
                  }}
                >
                  👍 {post.likeCount}
                </button>
                <button
                  className={`btn sm${post.disliked ? " primary" : ""}`}
                  type="button"
                  onClick={async () => {
                    const d = await api(`/api/posts/${post.id}/dislike`, { method: "POST" });
                    setPost((prev) =>
                      prev
                        ? { ...prev, disliked: d.disliked, dislikeCount: d.dislikeCount, liked: d.liked, likeCount: d.likeCount }
                        : prev,
                    );
                  }}
                >
                  👎 {post.dislikeCount ?? 0}
                </button>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href);
                    setNote("Link copied!");
                  }}
                >
                  Share
                </button>
                {viewer ? (
                  <button
                    className={`btn sm${post.saved ? " primary" : ""}`}
                    type="button"
                    onClick={async () => {
                      try {
                        const d = await api(`/api/posts/${post.id}/save`, { method: "POST" });
                        setPost((prev) => (prev ? { ...prev, saved: Boolean(d.saved) } : prev));
                        setNote(d.saved ? "Saved! Find it on your Saved page." : "Removed from Saved.");
                      } catch (err) {
                        setNote(err instanceof Error ? err.message : "Sign in to save posts.");
                      }
                    }}
                  >
                    {post.saved ? "🔖 Saved" : "🔖 Save"}
                  </button>
                ) : null}
                {viewer ? (
                  <>
                    <button
                      className="btn sm"
                      type="button"
                      onClick={async () => {
                        const d = await api("/api/playlists", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ action: "watch-later", postId: post.id }),
                        });
                        setNote(d.saved ? "Saved to Watch Later." : "Removed from Watch Later.");
                      }}
                    >
                      🕒 Watch Later
                    </button>
                    <button className="btn sm" type="button" onClick={openPlaylists}>
                      + Playlist
                    </button>
                  </>
                ) : null}
                {firstVideo?.allowDownload ? (
                  <a className="btn sm" href={`/api/media/${firstVideo.id}?download=1`}>Download</a>
                ) : null}
              </div>

              {showPlaylistMenu ? (
                <div className="card stack" style={{ background: "var(--bg)" }}>
                  <strong>Save to playlist</strong>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      className="btn sm"
                      type="button"
                      onClick={async () => {
                        await api(`/api/playlists/${pl.id}`, {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ postId: post.id, action: "add" }),
                        });
                        setNote(`Added to "${pl.title}"!`);
                        setShowPlaylistMenu(false);
                      }}
                    >
                      + {pl.title}
                    </button>
                  ))}
                  <div className="row">
                    <input
                      value={newPlName}
                      onChange={(e) => setNewPlName(e.target.value)}
                      placeholder="New playlist name"
                      style={{ flex: 1 }}
                    />
                    <button
                      className="btn sm primary"
                      type="button"
                      onClick={async () => {
                        if (!newPlName.trim()) return;
                        await api("/api/playlists", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ title: newPlName.trim(), postId: post.id }),
                        });
                        setNote(`Created "${newPlName.trim()}" and saved!`);
                        setNewPlName("");
                        setShowPlaylistMenu(false);
                      }}
                    >
                      Create & Save
                    </button>
                  </div>
                </div>
              ) : null}

              {note ? <p className="muted" style={{ margin: 0 }}>{note}</p> : null}

              {!firstVideo && post.gameViolence && !post.gifUrl && post.media.length === 0 ? <span className="badge game-violence-label">🎮 Game violence</span> : null}
              <GameViolenceGate active={post.gameViolence && Boolean(post.gifUrl || post.media.some((m) => !firstVideo || m.id !== firstVideo.id))} postId={post.id}>
              <div className="stack">
              {post.gifUrl ? <DoubleTapLike onLike={doubleTapLike}><img className="media" src={post.gifUrl} alt="GIF" /></DoubleTapLike> : null}
              {post.media
                .filter((m) => !firstVideo || m.id !== firstVideo.id)
                .map((item) => (
                  <div key={item.id} className="stack">
                    {item.kind === "image" ? <DoubleTapLike onLike={doubleTapLike}><img className="media" src={`/api/media/${item.id}`} alt="" /></DoubleTapLike> : null}
                    {item.kind === "video" ? <video className="media" src={`/api/media/${item.id}`} controls playsInline /> : null}
                    {item.kind === "audio" ? <audio src={`/api/media/${item.id}`} controls /> : null}
                    {item.kind === "model" ? <ModelViewer src={`/api/media/${item.id}`} filename={item.filename} /> : null}
                    {item.allowDownload ? <a className="btn sm" href={`/api/media/${item.id}?download=1`}>Download</a> : null}
                  </div>
                ))}

              </div>
              </GameViolenceGate>

              {post.body ? (
                <div className="stack" style={{ background: "var(--bg)", padding: 12, borderRadius: 12 }}>
                  <p
                    style={{
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      maxHeight: descOpen ? "none" : 110,
                      overflow: "hidden",
                    }}
                  >
                    <MentionText text={post.body} />
                  </p>
                  {post.body.length > 180 ? (
                    <button className="btn sm" type="button" onClick={() => setDescOpen((d) => !d)} style={{ alignSelf: "flex-start" }}>
                      {descOpen ? "Show less" : "Show more"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {post.tags && post.tags.length > 0 ? (
                <div className="row">
                  {post.tags.map((tag) => (
                    <Link key={tag} className="badge" href={`/discover?tag=${encodeURIComponent(tag)}`}>
                      #{tag}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="card stack">
              <h3>Comments ({comments.length})</h3>
              <form
                className="stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  try {
                    await api(`/api/posts/${id}/comments`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({
                        body: form.get("body"),
                        gifUrl: gif?.url,
                        gifPreview: gif?.preview,
                        parentId: replyTo?.id ?? null,
                      }),
                    });
                    setGif(null);
                    setReplyTo(null);
                    setShowGifPicker(false);
                    event.currentTarget.reset();
                    load();
                  } catch (err) {
                    setNote(err instanceof Error ? err.message : "Could not comment.");
                  }
                }}
              >
                {replyTo ? (
                  <div className="row notice" style={{ justifyContent: "space-between" }}>
                    <span>Replying to @{replyTo.username}</span>
                    <button className="btn sm" type="button" onClick={() => setReplyTo(null)}>Cancel</button>
                  </div>
                ) : null}
                <textarea name="body" placeholder={replyTo ? `Reply to @${replyTo.username}...` : "Add a comment..."} />
                <div className="row">
                  <button className="btn sm" type="button" onClick={() => setShowGifPicker((s) => !s)}>
                    {showGifPicker ? "Hide GIFs" : "Add GIF"}
                  </button>
                  <button className="btn primary sm" type="submit">
                    {replyTo ? "Reply" : "Comment"}
                  </button>
                </div>
                {showGifPicker ? <GifPicker onPick={(g) => { setGif(g); setShowGifPicker(false); }} /> : null}
                {gif ? <img src={gif.preview} alt="" style={{ maxHeight: 120, objectFit: "contain" }} /> : null}
              </form>

              {topComments.map((comment) => {
                const replies = repliesByParent.get(comment.id) ?? [];
                return (
                  <div key={comment.id} className="stack" style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <Link className="row" href={`/u/${comment.username}`}>
                        <Avatar username={comment.username} src={comment.avatarId ? "/api/media/" + comment.avatarId : null} size={32} />
                        <div>
                          {comment.isPinned ? <div className="pinned-tag">📌 Pinned by creator</div> : null}
                          <strong>@{comment.username}</strong>{" "}
                          <span className="muted" style={{ fontSize: 12 }}>
                            {new Date(comment.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </Link>
                      <div className="row" style={{ gap: 6 }}>
                        {viewer ? (
                          <button className="btn sm" type="button" onClick={() => setReplyTo(comment)}>
                            Reply
                          </button>
                        ) : null}
                        {isAuthor ? (
                          <button
                            className="btn sm"
                            type="button"
                            onClick={async () => {
                              await api(`/api/comments/${comment.id}/pin`, { method: "POST" });
                              load();
                            }}
                          >
                            {comment.isPinned ? "Unpin" : "Pin"}
                          </button>
                        ) : null}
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
                    </div>
                    {comment.body ? <p style={{ margin: 0 }}><MentionText text={comment.body} /></p> : null}
                    <CommentReactions reactions={comment.reactions ?? []} canReact={Boolean(viewer)} onReact={(emoji) => reactToComment(comment.id, emoji)} />
                    {comment.gifUrl ? <img className="media" style={{ maxHeight: 200 }} src={comment.gifUrl} alt="GIF" /> : null}

                    {replies.map((rep) => (
                      <div key={rep.id} className="comment-reply stack">
                        <div className="row" style={{ justifyContent: "space-between" }}>
                          <span className="row" style={{ gap: 8 }}><Avatar username={rep.username} src={rep.avatarId ? "/api/media/" + rep.avatarId : null} size={32} /><strong>@{rep.username}</strong></span>
                          {viewer && (viewer.isAdmin || viewer.username === rep.username) ? (
                            <button
                              className="btn sm danger-btn"
                              type="button"
                              onClick={async () => {
                                await api(`/api/comments/${rep.id}`, { method: "DELETE" });
                                load();
                              }}
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                        {rep.body ? <p style={{ margin: 0 }}><MentionText text={rep.body} /></p> : null}
                        <CommentReactions reactions={rep.reactions ?? []} canReact={Boolean(viewer)} onReact={(emoji) => reactToComment(rep.id, emoji)} />
                        {rep.gifUrl ? <img className="media" style={{ maxHeight: 160 }} src={rep.gifUrl} alt="GIF" /> : null}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            {related.length > 0 ? (
              <div className="card stack">
                <h3>Up Next</h3>
                {related.map((r) => (
                  <Link key={r.id} href={`/post/${r.id}`} className="row" style={{ alignItems: "center" }}>
                    <div style={{ width: 120, flexShrink: 0 }} className="thumb-box">
                      {r.thumbnailId ? (
                        <img src={`/api/media/${r.thumbnailId}`} alt="" />
                      ) : r.media[0]?.kind === "image" ? (
                        <img src={`/api/media/${r.media[0].id}`} alt="" />
                      ) : (
                        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>▶</div>
                      )}
                      {r.durationSec ? <span className="thumb-dur">{formatDuration(r.durationSec)}</span> : null}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong>{r.title || r.body.slice(0, 50) || "Untitled"}</strong>
                      <div className="muted" style={{ fontSize: 13 }}>
                        @{r.author.username} · {formatCount(r.viewCount ?? 0)} views
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Shell>
  );
}

const COMMENT_REACT_CHOICES = ["❤️", "😂", "🔥", "👀", "⭐"];

function CommentReactions({
  reactions,
  canReact,
  onReact,
}: {
  reactions: { emoji: string; count: number; reacted: boolean }[];
  canReact: boolean;
  onReact: (emoji: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="react-bar comment-react-bar">
      {reactions.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className={`react-pill${r.reacted ? " active" : ""}`}
          disabled={!canReact}
          onClick={() => onReact(r.emoji)}
        >
          {r.emoji} {r.count}
        </button>
      ))}
      {canReact ? (
        <button type="button" className="react-pill" onClick={() => setOpen((o) => !o)} title="React to comment">
          + 😊
        </button>
      ) : null}
      {open
        ? COMMENT_REACT_CHOICES.filter((e) => !reactions.some((r) => r.emoji === e)).map((emoji) => (
            <button key={emoji} type="button" className="react-pill" onClick={() => { setOpen(false); onReact(emoji); }}>
              {emoji}
            </button>
          ))
        : null}
    </div>
  );
}
