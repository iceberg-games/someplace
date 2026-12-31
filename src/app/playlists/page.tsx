"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

type PlaylistSummary = {
  id: string;
  title: string;
  description: string;
  isWatchLater: boolean;
  isPublic: boolean;
  itemCount: number;
  coverMediaId: string | null;
};

export default function PlaylistsPage() {
  const [playlists, setPlaylists] = useState<PlaylistSummary[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState("");
  const [activePosts, setActivePosts] = useState<Post[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [note, setNote] = useState("");

  const loadList = () =>
    api("/api/playlists")
      .then((d) => setPlaylists(d.playlists ?? []))
      .catch(() => setPlaylists([]));

  const openPlaylist = (id: string) => {
    setActiveId(id);
    api(`/api/playlists/${id}`)
      .then((d) => {
        setActiveTitle(d.playlist?.title ?? "Playlist");
        setActivePosts(d.posts ?? []);
      })
      .catch(() => setActivePosts([]));
  };

  useEffect(() => {
    loadList();
  }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>Playlists & Watch Later</h2>

        <form
          className="card stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            try {
              await api("/api/playlists", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ title: title.trim(), description: description.trim(), isPublic }),
              });
              setTitle("");
              setDescription("");
              setNote("Playlist created!");
              loadList();
            } catch (err) {
              setNote(err instanceof Error ? err.message : "Could not create playlist.");
            }
          }}
        >
          <strong>Create a playlist</strong>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Playlist title (e.g. Best Gaming Clips)" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description (optional)" />
          <label className="row">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            Show on my channel
          </label>
          <button className="btn primary sm" type="submit" style={{ alignSelf: "flex-start" }}>Create playlist</button>
          {note ? <p className="muted" style={{ margin: 0 }}>{note}</p> : null}
        </form>

        {!playlists ? <p className="muted">Loading playlists...</p> : null}
        {playlists?.length === 0 ? (
          <div className="card"><p className="muted" style={{ margin: 0 }}>Sign in to create playlists and use Watch Later.</p></div>
        ) : null}

        <div className="stack">
          {playlists?.map((pl) => (
            <div key={pl.id} className="card row" style={{ justifyContent: "space-between" }}>
              <div className="row">
                <div style={{ width: 64, height: 48, borderRadius: 10, overflow: "hidden", background: "var(--bg)", flexShrink: 0 }}>
                  {pl.coverMediaId ? (
                    <img src={`/api/media/${pl.coverMediaId}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {pl.isWatchLater ? "🕒" : "📺"}
                    </div>
                  )}
                </div>
                <div>
                  <strong>{pl.isWatchLater ? "🕒 " : ""}{pl.title}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {pl.itemCount} {pl.itemCount === 1 ? "video" : "videos"} · {pl.isPublic ? "Public" : "Private"}
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm primary" type="button" onClick={() => openPlaylist(pl.id)}>Open</button>
                {!pl.isWatchLater ? (
                  <button
                    className="btn sm danger-btn"
                    type="button"
                    onClick={async () => {
                      await api("/api/playlists", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "delete", playlistId: pl.id }),
                      });
                      if (activeId === pl.id) setActiveId(null);
                      loadList();
                    }}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {activeId ? (
          <div className="stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h3>{activeTitle}</h3>
              <button className="btn sm" type="button" onClick={() => setActiveId(null)}>Close</button>
            </div>
            {activePosts.length === 0 ? (
              <div className="card"><p className="muted" style={{ margin: 0 }}>No videos in this playlist yet. Click &ldquo;+ Playlist&rdquo; or &ldquo;Later&rdquo; on any post!</p></div>
            ) : null}
            {activePosts.map((post) => (
              <div key={post.id} className="stack">
                <PostCard post={post} onChange={() => openPlaylist(activeId)} />
                <button
                  className="btn sm"
                  type="button"
                  style={{ alignSelf: "flex-end" }}
                  onClick={async () => {
                    await api(`/api/playlists/${activeId}`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ postId: post.id, action: "remove" }),
                    });
                    openPlaylist(activeId);
                    loadList();
                  }}
                >
                  Remove from {activeTitle}
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
