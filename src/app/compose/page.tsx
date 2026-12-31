"use client";

import { useState } from "react";
import { LIMITS } from "@/lib/limits";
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
        if (checking) return;
        const data = new FormData(form);
        const attached = data.getAll("files").filter((item): item is File => typeof item !== "string");
        data.delete("files");
        for (const file of attached) {
          if (file.size === 0 && file.name === "") continue;
          if (file.size === 0) {
            setStatus("That file is empty. Choose another file.");
            return;
          }
          const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
          const kind: "image" | "video" | "audio" | "model" | null =
            ["jpg","jpeg","png","webp","gif","heic","heif"].includes(ext) ? "image" :
            ["mp4","mov","m4v","webm"].includes(ext) ? "video" :
            ["mp3","wav","ogg","m4a"].includes(ext) ? "audio" :
            ["glb","gltf","obj","fbx"].includes(ext) ? "model" :
            ["image","video","audio"].includes(file.type.split("/")[0]) ? file.type.split("/")[0] as "image" | "video" | "audio" : null;
          if (kind && file.size > LIMITS[kind]) {
            setStatus("File too big (max " + Math.round(LIMITS[kind] / 1024 / 1024) + " MB for " + kind + ").");
            return;
          }
          data.append("files", file);
        }
        if (attached.length > 4) {
          setStatus("You can attach up to 4 files.");
          return;
        }
        if (gif) {
          data.set("gifUrl", gif.url);
          data.set("gifPreview", gif.preview);
          data.set("gifSource", gif.source);
        }
        setChecking(true);
        setStatus("Checking your upload...");
        try {
          const response = await fetch("/api/posts", { method: "POST", body: data, credentials: "same-origin" });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (payload.error) setStatus(payload.error);
            else if (response.status === 413) setStatus("File too big (max 32 MB for video, 16 MB for 3D models, 12 MB for audio, 8 MB for images).");
            else if (response.status === 415) setStatus("That file type is not supported.");
            else setStatus("The server couldn't finish uploading your post. Please try again.");
            return;
          }
          const post = payload.post;
          if (post?.status === "published") {
            window.location.href = "/post/" + post.id;
            return;
          }
          if (post?.status === "review") {
            setStatus("Your upload is waiting for a second look. It is not public yet.");
            return;
          }
          if (post?.status === "blocked") {
            setStatus(post.blockMessage || "Something went wrong");
            return;
          }
          setStatus(post?.blockMessage || "The server didn't confirm your upload. Check your profile before trying again.");
        } catch {
          setStatus("The upload was interrupted. Check your connection and try again.");
        } finally {
          setChecking(false);
        }
      }}>
        <h2>New post</h2>
        <textarea name="body" placeholder="What is happening?" />
        <input name="files" type="file" multiple accept="image/*,video/*,audio/*,.glb,.gltf,.obj,.fbx,.gif,.mp3,.wav,.m4a,.heic,.heif" />
        <p className="muted">Up to 4 files. Max per file: images and GIFs 8 MB, videos 32 MB, audio 12 MB, 3D models 16 MB.</p>
        <label className="row"><input type="checkbox" name="allowDownload" value="true" /> Allow downloads</label>
        <label className="row"><input type="checkbox" name="declaredOriginal" value="true" /> This is my original character</label>
        <label className="row"><input type="checkbox" name="declaredRights" value="true" /> I own the rights to this</label>
        <button className="btn" type="button" onClick={() => setShowGifs((value) => !value)}>GIF</button>
        {showGifs ? <GifPicker onPick={(choice) => { setGif(choice); setShowGifs(false); }} /> : null}
        {gif ? <img className="media" src={gif.preview} alt="Selected GIF" /> : null}
        {checking ? <p className="notice"><span className="loading-pixels"><i /><i /><i /></span> Checking your upload...</p> : null}
        {status ? <p>{status}</p> : null}
        <button className="btn primary" type="submit" disabled={checking}>Share</button>
      </form>
    </Shell>
  );
}
