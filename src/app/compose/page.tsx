"use client";

import { useState } from "react";
import { GifPicker, type GifChoice } from "@/components/GifPicker";
import { Shell } from "@/components/Shell";

export default function ComposePage() {
  const [status, setStatus] = useState("");
  const [gif, setGif] = useState<GifChoice | null>(null);
  const [showGifs, setShowGifs] = useState(false);
  const [checking, setChecking] = useState(false);

  return (
    <Shell>
      <form className="card stack" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        if (gif) {
          data.set("gifUrl", gif.url);
          data.set("gifPreview", gif.preview);
          data.set("gifSource", gif.source);
        }
        setChecking(true);
        setStatus("Checking your upload...");
        const response = await fetch("/api/posts", { method: "POST", body: data, credentials: "same-origin" });
        const payload = await response.json().catch(() => ({}));
        setChecking(false);
        if (!response.ok) {
          setStatus(payload.error || "Something went wrong");
          return;
        }
        const post = payload.post;
        if (post?.status === "published") {
          window.location.href = `/post/${post.id}`;
          return;
        }
        if (post?.status === "review") {
          setStatus("Your upload is waiting for a second look. It is not public yet.");
          return;
        }
        setStatus(post?.blockMessage || "Something went wrong");
      }}>
        <h2>New post</h2>
        <textarea name="body" placeholder="What is happening?" />
        <input name="files" type="file" multiple accept="image/*,video/*,audio/*,.glb,.gltf,.obj,.fbx,.mp3,.wav,.m4a" />
        <label className="row"><input type="checkbox" name="allowDownload" value="true" /> Allow downloads</label>
        <label className="row"><input type="checkbox" name="declaredOriginal" value="true" /> This is my original character</label>
        <label className="row"><input type="checkbox" name="declaredRights" value="true" /> I own the rights to this</label>
        <button className="btn" type="button" onClick={() => setShowGifs((value) => !value)}>GIF</button>
        {showGifs ? <GifPicker onPick={(choice) => { setGif(choice); setShowGifs(false); }} /> : null}
        {gif ? <img className="media" src={gif.preview} alt="Selected GIF" /> : null}
        {checking ? <p className="notice"><span className="loading-pixels"><i /><i /><i /></span> Checking your upload...</p> : null}
        {status ? <p>{status}</p> : null}
        <button className="btn primary" type="submit">Share</button>
      </form>
    </Shell>
  );
}
