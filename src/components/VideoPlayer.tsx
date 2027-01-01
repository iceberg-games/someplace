"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { VideoExtras, useVideoExtrasData, type VideoComment } from "./VideoExtras";
import { getMyPersonalization, type MyPersonalization } from "@/lib/personal-client";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoPlayer({
  src,
  poster,
  postId,
  resumeSec = 0,
  theater = false,
  onToggleTheater,
  description = "",
  comments = [],
  title = "",
  extras = false,
}: {
  src: string;
  poster?: string | null;
  postId?: string;
  resumeSec?: number;
  theater?: boolean;
  onToggleTheater?: () => void;
  description?: string;
  comments?: VideoComment[];
  title?: string;
  extras?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const resumedRef = useRef(false);
  const lastSavedRef = useRef(0);
  const [data,setData]=useVideoExtrasData(extras?postId:undefined);
  const [quality,setQualityState]=useState<string|null>(null);
  const [captionsOn,setCaptionsOn]=useState(false);
  const [captionUrl,setCaptionUrl]=useState("");
  const [autoMini,setAutoMini]=useState(false);
  const shellRef=useRef<HTMLDivElement|null>(null);
  const changeRef=useRef<{time:number;playing:boolean}|null>(null);
  const miniDismissed=useRef(false);

  useEffect(()=>{
    let live=true;
    getMyPersonalization().then(d=>{if(live)setQualityState(d.settings.quality);}).catch(()=>{if(live)setQualityState("original");});
    const changed=(e:Event)=>changeQuality((e as CustomEvent<MyPersonalization>).detail.settings.quality);
    window.addEventListener("someplace-personalization",changed);
    return()=>{live=false;window.removeEventListener("someplace-personalization",changed);};
  },[]);

  function changeQuality(q:string){
    setQualityState(old=>{
      if(old===q)return old;
      const v=ref.current;
      if(v&&v.readyState>0)changeRef.current={time:v.currentTime,playing:!v.paused};
      return q;
    });
  }

  useEffect(()=>{
    if(!data.captions){setCaptionUrl("");return;}
    const url=URL.createObjectURL(new Blob([data.captions],{type:"text/vtt"}));
    setCaptionUrl(url);
    return()=>URL.revokeObjectURL(url);
  },[data.captions]);

  useEffect(()=>{
    const v=ref.current;if(!v)return;
    for(let i=0;i<v.textTracks.length;i++)v.textTracks[i].mode=captionsOn?"showing":"disabled";
  },[captionsOn,captionUrl,quality]);

  useEffect(()=>{
    const el=shellRef.current;if(!el||!extras)return;
    const observer=new IntersectionObserver(entries=>{
      const v=ref.current;
      const entry=entries[0];
      if(entry.isIntersecting){setAutoMini(false);miniDismissed.current=false;}
      else if(v&&!v.paused&&!miniDismissed.current&&document.pictureInPictureElement!==v)setAutoMini(true);
    },{threshold:0});
    observer.observe(el);
    return()=>observer.disconnect();
  },[extras]);

  const videoSrc=quality&&quality!=="original"&&/^\/api\/media\/[0-9a-f-]+$/i.test(src)
    ? src+"?quality="+encodeURIComponent(quality) : src;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      const v = ref.current;
      if (!v) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") {
        e.preventDefault();
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      } else if (k === "m") {
        v.muted = !v.muted;
      } else if (k === "f") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else v.requestFullscreen?.().catch(() => {});
      } else if (k === "t" && onToggleTheater) {
        onToggleTheater();
      } else if (k === "j" || e.key === "ArrowLeft") {
        v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (k === "l" || e.key === "ArrowRight") {
        v.currentTime = Math.min(v.duration || v.currentTime + 10, v.currentTime + 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onToggleTheater]);

  const saveProgress = (force = false) => {
    const v = ref.current;
    if (!v || !postId) return;
    const now = Date.now();
    if (!force && now - lastSavedRef.current < 5000) return;
    lastSavedRef.current = now;
    api("/api/history", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        postId,
        progressSec: Math.floor(v.currentTime || 0),
        durationSec: Math.floor(v.duration || 0),
      }),
    }).catch(() => {});
  };

  return (
    <div ref={shellRef} className={`player-shell${theater ? " theater" : ""}`}>
      {autoMini ? <button type="button" className="btn sm auto-mini-close" onClick={()=>{setAutoMini(false);miniDismissed.current=true;ref.current?.pause();}}>Close mini player ✕</button> : null}
      <video
        ref={ref}
        src={quality===null?undefined:videoSrc}
        className={autoMini?"auto-mini-video":undefined}
        poster={poster || undefined}
        controls
        playsInline
        loop={loop}
        style={{ width: "100%", display: "block", borderRadius: 0 }}
        onLoadedMetadata={() => {
          const v = ref.current;
          if (!v) return;
          const changed=changeRef.current;
          if(changed){
            changeRef.current=null;
            v.currentTime=changed.time;
            v.playbackRate=speed;
            if(changed.playing)void v.play().catch(()=>{});
            resumedRef.current=true;
            return;
          }
          const q=new URLSearchParams(window.location.search);
          if(extras&&(q.has("clip")||q.has("t"))){resumedRef.current=true;return;}
          if(v.currentTime>0){resumedRef.current=true;return;}
          if (resumedRef.current) return;
          if (resumeSec > 3 && (!v.duration || resumeSec < v.duration - 5)) {
            v.currentTime = resumeSec;
            resumedRef.current = true;
          }
        }}
        onTimeUpdate={() => saveProgress(false)}
        onPause={() => saveProgress(true)}
        onEnded={() => {setAutoMini(false);saveProgress(true);}}
      >
        {captionUrl?<track kind="subtitles" src={captionUrl} srcLang="en" label="Captions" onLoad={()=>{
          const v=ref.current;if(v)for(let i=0;i<v.textTracks.length;i++)v.textTracks[i].mode=captionsOn?"showing":"disabled";
        }}/>:null}
      </video>
      <div className="player-bar">
        <div className="row" style={{ gap: 6 }}>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              if (ref.current) ref.current.currentTime = Math.max(0, ref.current.currentTime - 10);
            }}
          >
            -10s
          </button>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              if (ref.current) ref.current.currentTime = Math.min(ref.current.duration || ref.current.currentTime + 10, ref.current.currentTime + 10);
            }}
          >
            +10s
          </button>
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            style={{ width: "auto", padding: "6px 10px", fontSize: 13 }}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>{s}x</option>
            ))}
          </select>
          <button
            className={`btn sm${loop ? " primary" : ""}`}
            type="button"
            onClick={() => setLoop((l) => !l)}
          >
            {loop ? "Loop: On" : "Loop"}
          </button>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {onToggleTheater ? (
            <button className={`btn sm${theater ? " primary" : ""}`} type="button" onClick={onToggleTheater}>
              {theater ? "Default view" : "Theater"}
            </button>
          ) : null}
          <button className="btn sm" type="button" onClick={() => setShowShortcuts((s) => !s)}>
            Keys
          </button>
        </div>
      </div>
      {showShortcuts ? (
        <div style={{ padding: "8px 12px", fontSize: 12, borderTop: "1px solid var(--border)" }} className="muted">
          Shortcuts: Space/K play-pause · J/L or ←/→ seek ±10s · M mute · F fullscreen · T theater
        </div>
      ) : null}
      {extras&&postId ? <VideoExtras video={ref} postId={postId} src={videoSrc} description={description}
        comments={comments} title={title} data={data} onCaptions={v=>setData(d=>({...d,captions:v}))}
        quality={quality??"original"} setQuality={changeQuality} captionsOn={captionsOn} setCaptionsOn={setCaptionsOn}/> : null}
    </div>
  );
}
