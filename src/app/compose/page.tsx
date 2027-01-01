"use client";
import { RemixComposer } from "@/components/RemixComposer";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GifPicker, type GifChoice } from "@/components/GifPicker";
import { type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { CATEGORIES } from "@/lib/categories";
import { api } from "@/lib/client";
import { LIMITS } from "@/lib/limits";

export default function ComposePage() {
  const [mode, setMode] = useState<"post" | "poll">("post");
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [gif, setGif] = useState<GifChoice | null>(null);
  const [showGifs, setShowGifs] = useState(false);
  const [checking, setChecking] = useState(false);
  const [category, setCategory] = useState("Gaming");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [scheduleFor, setScheduleFor] = useState("");
  const [drafts, setDrafts] = useState<Post[]>([]);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [idea, setIdea] = useState("");
  const [genBusy, setGenBusy] = useState(false);
  const [genNote, setGenNote] = useState("");

  // Fills the form with a generated draft so the user can edit it. Never posts.
  async function generatePost() {
    if (genBusy) return;
    if (idea.trim().length < 2) {
      setGenNote("Type an idea first, like 'a funny post about my cat'.");
      return;
    }
    setGenBusy(true);
    setGenNote("✨ Dreaming up your post...");
    try {
      const d = await api("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idea }),
      });
      const form = formRef.current;
      if (form) {
        const title = form.elements.namedItem("title") as HTMLInputElement | null;
        const body = form.elements.namedItem("body") as HTMLTextAreaElement | null;
        const tags = form.elements.namedItem("tags") as HTMLInputElement | null;
        if (title && d.title) title.value = d.title;
        if (body) body.value = d.body ?? "";
        if (tags && d.tags) tags.value = d.tags;
      }
      if (d.gif?.url && mode === "post") setGif(d.gif as GifChoice);
      setGenNote(d.source === "ai" ? "✨ Draft ready! Edit anything you like, then publish when you're happy." : "✨ Draft ready (made with our fun templates)! Edit it, then publish when you're happy.");
    } catch (err) {
      setGenNote(err instanceof Error ? err.message : "Couldn't generate right now. Try again.");
    } finally {
      setGenBusy(false);
    }
  }

  const loadDrafts = () =>
    api("/api/posts?drafts=1")
      .then((d) => setDrafts(d.posts ?? []))
      .catch(() => {});

  const [attached, setAttached] = useState<{ url: string; name: string; type: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const creationFilesRef = useRef<File[]>([]);
  const [remixId,setRemixId]=useState("");
  const [scheduledLink,setScheduledLink]=useState("");
  useEffect(()=>{
    const id=new URLSearchParams(window.location.search).get("remix");
    if(id&&/^[0-9a-f-]{36}$/i.test(id))setRemixId(id);
  },[]);

  useEffect(() => {
    loadDrafts();
    // Files sent over from the GIF Maker or AI Picture Maker.
    if (new URLSearchParams(window.location.search).get("attach") !== "creation") return;
    void import("@/lib/creation-store").then(async ({ takeCreation }) => {
      const creation = await takeCreation("compose");
      if (!creation || creation.files.length === 0) return;
      const input = fileInputRef.current;
      const previews = creation.files.map((f) => ({ url: URL.createObjectURL(f.blob), name: f.name, type: f.type }));
      setAttached(previews);
      try {
        const dt = new DataTransfer();
        creationFilesRef.current = creation.files.map((f) => new File([f.blob], f.name, { type: f.type }));
        for (const f of creationFilesRef.current) dt.items.add(f);
        if (input) input.files = dt.files;
      } catch {
        // Older browsers: the preview still shows, but the user attaches the file manually.
      }
      const form = formRef.current;
      const body = form?.elements.namedItem("body") as HTMLTextAreaElement | null;
      if (body && creation.caption && !body.value) body.value = creation.caption;
      setStatus("Your creation is attached! Add a title or caption, then press Publish.");
      window.history.replaceState(null, "", "/compose");
    });
  }, []);

  function submitForm(form: HTMLFormElement, asDraft: boolean) {
    if (checking) return;
    const data = new FormData(form);
    let attached = data.getAll("files").filter((item): item is File => typeof item !== "string");
    if (!attached.some((f) => f.size > 0) && creationFilesRef.current.length) attached = creationFilesRef.current;
    data.delete("files");
    for (const file of attached) {
      if (file.size === 0 && file.name === "") continue;
      if (file.size === 0) {
        setStatus("That file is empty. Choose another file.");
        return;
      }
      const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
      const kind: "image" | "video" | "audio" | "model" | null =
        ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(ext) ? "image" :
        ["mp4", "mov", "m4v", "webm"].includes(ext) ? "video" :
        ["mp3", "wav", "ogg", "m4a"].includes(ext) ? "audio" :
        ["glb", "gltf", "obj", "fbx"].includes(ext) ? "model" :
        ["image", "video", "audio"].includes(file.type.split("/")[0]) ? (file.type.split("/")[0] as "image" | "video" | "audio") : null;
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

    data.set("category", category);
    data.set("postType", mode === "poll" ? "poll" : "post");
    if (mode === "poll") {
      data.set("pollOptions", JSON.stringify(pollOptions.map((o) => o.trim()).filter(Boolean)));
    }
    if (asDraft) data.set("draft", "true");
    if (!asDraft && scheduleFor) data.set("scheduledFor", new Date(scheduleFor).toISOString());

    if (gif) {
      data.set("gifUrl", gif.url);
      data.set("gifPreview", gif.preview);
      data.set("gifSource", gif.source);
    }

    setChecking(true);
    setProgress(0);
    setStatus("Uploading...");

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/posts", true);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        setProgress(pct);
        setStatus(pct >= 99 ? "Processing & checking your upload..." : `Uploading... ${pct}%`);
      }
    };
    xhr.onerror = () => {
      setChecking(false);
      setProgress(null);
      setStatus("The upload was interrupted. Check your connection and try again.");
    };
    xhr.onload = () => {
      setChecking(false);
      setProgress(100);
      let payload: { error?: string; post?: Post } = {};
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status < 200 || xhr.status >= 300) {
        setProgress(null);
        if (payload.error) setStatus(payload.error);
        else if (xhr.status === 413) setStatus("File too big (max 32 MB for video, 16 MB for 3D models, 12 MB for audio, 8 MB for images).");
        else setStatus("The server couldn't finish uploading your post. Please try again.");
        return;
      }
      const post = payload.post;
      if (post?.status === "published") {
        window.location.href = "/post/" + post.id;
        return;
      }
      if (post?.status === "draft" || post?.status === "scheduled") {
        if(post.status==="scheduled")setScheduledLink("/post/"+post.id);
        setStatus(post.status === "draft" ? "Saved to drafts!" : "Scheduled! It will publish automatically.");
        form.reset();
        setGif(null);
        setProgress(null);
        loadDrafts();
        return;
      }
      if (post?.status === "blocked") {
        setStatus(post.blockMessage || "Something went wrong");
        return;
      }
      setStatus(post?.blockMessage || "Upload saved.");
    };
    if(remixId)data.set("remixOf",remixId);
    xhr.send(data);
  }

  return (
    <Shell>
      <div className="stack">
        <div className="row">
          <button type="button" className={`chip${mode === "post" ? " active" : ""}`} onClick={() => setMode("post")}>
            Video / Media / Post
          </button>
          <button type="button" className={`chip${mode === "poll" ? " active" : ""}`} onClick={() => setMode("poll")}>
            Community Poll
          </button>
        </div>

        <form
          ref={formRef}
          className="card stack"
          onSubmit={(event) => {
            event.preventDefault();
            submitForm(event.currentTarget, false);
          }}
        >
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>{mode === "poll" ? "New Community Poll" : "Upload & Post"}</h2>
            <button className="btn sm generate-btn" type="button" onClick={() => setGenOpen((o) => !o)}>
              {genOpen ? "Hide Generate" : "✨ Generate"}
            </button>
          </div>
          {genOpen ? (
            <div className="generate-box stack">
              <strong>✨ Generate a post from an idea</strong>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input
                  value={idea}
                  maxLength={200}
                  onChange={(e) => setIdea(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void generatePost();
                    }
                  }}
                  placeholder="e.g. a funny post about my cat"
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button className="btn sm primary" type="button" disabled={genBusy} onClick={() => void generatePost()}>
                  {genBusy ? "Generating..." : "Generate"}
                </button>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                It writes a caption with hashtags and picks a matching GIF, then fills in the form. Nothing gets posted until you press Publish.
              </p>
              {genNote ? <p style={{ margin: 0 }}>{genNote}</p> : null}
            </div>
          ) : null}
          <input name="title" placeholder={mode === "poll" ? "Poll question" : "Video or post title (optional)"} maxLength={120} />
          <textarea name="body" placeholder={mode === "poll" ? "Extra context (optional)" : "Description, thoughts, or #hashtags..."} />

          <div className="row">
            <label style={{ flex: 1 }}>
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label style={{ flex: 1 }}>
              Tags (comma or space separated)
              <input name="tags" placeholder="gaming, funny, animation" />
            </label>
          </div>

          {mode === "poll" ? (
            <div className="stack">
              <strong>Poll options</strong>
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                />
              ))}
              {pollOptions.length < 6 ? (
                <button className="btn sm" type="button" onClick={() => setPollOptions([...pollOptions, ""])} style={{ alignSelf: "flex-start" }}>
                  + Add option
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {remixId?<RemixComposer id={remixId} onAttach={file=>{
                creationFilesRef.current=[file];
                try{const dt=new DataTransfer();dt.items.add(file);if(fileInputRef.current)fileInputRef.current.files=dt.files;}catch{}
                setAttached([{url:URL.createObjectURL(file),name:file.name,type:file.type}]);
                const form=formRef.current;
                const body=form?.elements.namedItem("body") as HTMLTextAreaElement|null;
                if(body&&!body.value)body.value="Remixed from "+window.location.origin+"/post/"+remixId;
              }}/>:null}
              {scheduledLink?<p className="notice"><Link href={scheduledLink}><u>Open and share your scheduled premiere</u></Link></p>:null}
              <label>
                Video, photo, GIF, audio, or 3D model
                <input
                  ref={fileInputRef}
                  name="files"
                  type="file"
                  multiple
                  accept="image/*,video/*,audio/*,.glb,.gltf,.obj,.fbx,.gif,.mp3,.wav,.m4a,.heic,.heif"
                />
              </label>
              <label>
                Custom thumbnail (optional — videos auto-grab a frame if left blank)
                <input name="thumbnail" type="file" accept="image/*" />
              </label>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Videos under 60 seconds automatically appear in Shorts! Max per file: images/GIFs 8 MB, videos 32 MB, audio 12 MB, 3D models 16 MB.
              </p>
              <label className="row"><input type="checkbox" name="allowDownload" value="true" /> Allow downloads</label>
              <label className="row"><input type="checkbox" name="gameViolence" value="true" /> Game violence — this video game post includes violence, blood, or gore</label>
              <label className="row"><input type="checkbox" name="declaredOriginal" value="true" /> This is my original character</label>
              <label className="row"><input type="checkbox" name="declaredRights" value="true" /> I own the rights to this</label>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" type="button" onClick={() => setShowGifs((value) => !value)}>
                  {showGifs ? "Hide GIF picker" : "Add GIF from KLIPY"}
                </button>
                <Link className="btn sm" href="/create/gif">🎞️ GIF Maker</Link>
                <Link className="btn sm" href="/create/ai">🤖 AI Picture</Link>
              </div>
              {attached.length ? (
                <div className="stack" style={{ gap: 6 }}>
                  <strong>Attached from Create</strong>
                  <div className="gif-thumbs">
                    {attached.map((a) => (
                      <div key={a.url} className="gif-thumb"><img src={a.url} alt={a.name} /></div>
                    ))}
                  </div>
                </div>
              ) : null}
              {showGifs ? <GifPicker onPick={(choice) => { setGif(choice); setShowGifs(false); }} /> : null}
              {gif ? <img className="media" src={gif.preview} alt="Selected GIF" /> : null}
            </>
          )}

          <label>
            Schedule for later (optional)
            <input type="datetime-local" value={scheduleFor} onChange={(e) => setScheduleFor(e.target.value)} />
          </label>

          {progress !== null ? (
            <div className="stack" style={{ gap: 6 }}>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          ) : null}

          {checking ? (
            <p className="notice"><span className="loading-pixels"><i /><i /><i /></span> {status || "Uploading..."}</p>
          ) : status ? (
            <p style={{ margin: 0 }}>{status}</p>
          ) : null}

          <div className="row">
            <button className="btn primary" type="submit" disabled={checking}>
              {scheduleFor ? "Schedule" : "Publish"}
            </button>
            <button
              className="btn"
              type="button"
              disabled={checking}
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (form) submitForm(form, true);
              }}
            >
              Save as Draft
            </button>
          </div>
        </form>

        {drafts.length > 0 ? (
          <div className="card stack">
            <h3>Your Drafts & Scheduled ({drafts.length})</h3>
            {drafts.map((d) => (
              <div key={d.id} className="row" style={{ justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                <div>
                  <strong>{d.title || d.body.slice(0, 50) || "Untitled draft"}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {d.status === "scheduled" && d.scheduledFor
                      ? `Scheduled for ${new Date(d.scheduledFor).toLocaleString()}`
                      : "Draft"}
                  </div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Link className="btn sm" href={`/post/${d.id}`}>Preview</Link>
                  <button
                    className="btn sm primary"
                    type="button"
                    onClick={async () => {
                      await api(`/api/posts/${d.id}/publish`, { method: "POST" });
                      loadDrafts();
                    }}
                  >
                    Publish now
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
