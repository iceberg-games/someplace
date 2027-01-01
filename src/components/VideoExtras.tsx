"use client";
import Link from "next/link";
import { useEffect,useMemo,useRef,useState,type RefObject } from "react";
import { api } from "@/lib/client";
import { commentTimes,formatTime,parseChapters } from "@/lib/video-time";

export type VideoComment={id:string;body:string;username:string};
type Related={id:string;title:string;username:string};
type Data={captions:string;owner:boolean;original:Related|null;remixes:Related[]};
type Party={id:string;host:boolean;position:number;playing:boolean;messages:{id:string;body:string;username:string;createdAt:string}[]};

export function useVideoExtrasData(postId?:string){
 const [data,setData]=useState<Data>({captions:"",owner:false,original:null,remixes:[]});
 useEffect(()=>{
   let live=true;
   setData({captions:"",owner:false,original:null,remixes:[]});
   if(postId)api("/api/video/"+postId).then(d=>{if(live)setData(d);}).catch(()=>{});
   return()=>{live=false;};
 },[postId]);
 return [data,setData] as const;
}

export function VideoExtras({video,postId,src,description,comments,title,data,onCaptions,quality,setQuality,captionsOn,setCaptionsOn}:{
 video:RefObject<HTMLVideoElement|null>;postId:string;src:string;description:string;comments:VideoComment[];title:string;
 data:Data;onCaptions:(v:string)=>void;quality:string;setQuality:(q:string)=>void;
 captionsOn:boolean;setCaptionsOn:(v:boolean)=>void;
}){
 const [time,setTime]=useState(0);
 const [duration,setDuration]=useState(0);
 const [note,setNote]=useState("");
 const [panel,setPanel]=useState<""|"clip"|"party"|"captions">("");
 const [clipStart,setClipStart]=useState(0);
 const [clipLength,setClipLength]=useState(10);
 const [clipUrl,setClipUrl]=useState("");
 const [activeClip,setActiveClip]=useState<{start:number;end:number}|null>(null);
 const [comment,setComment]=useState("");
 const [added,setAdded]=useState<VideoComment[]>([]);
 const [partyId,setPartyId]=useState("");
 const [party,setParty]=useState<Party|null>(null);
 const [chat,setChat]=useState("");
 const [busy,setBusy]=useState(false);
 const partyRef=useRef<Party|null>(null);
 const initialized=useRef(false);
 const clipRef=useRef<{start:number;end:number}|null>(null);
 clipRef.current=activeClip;
 partyRef.current=party;

 const chapters=useMemo(()=>parseChapters(description).filter(c=>!duration||c.time<duration),[description,duration]);
 const markers=useMemo(()=>[...comments,...added].flatMap(c=>commentTimes(c.body)
   .filter(t=>!duration||t<=duration).map(t=>({...c,time:t}))),[comments,added,duration]);

 function message(e:unknown){setNote(e instanceof Error?e.message:"Something went wrong.");}
 function post(body:Record<string,unknown>){
   return api("/api/video/"+postId,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 }
 function seek(t:number){const v=video.current;if(v){v.currentTime=Math.max(0,Math.min(v.duration||t,t));setTime(v.currentTime);}}
 async function copy(url:string){
   try{await navigator.clipboard.writeText(url);setNote("Link copied!");}
   catch{setNote("Copy this link: "+url);}
 }

 useEffect(()=>{
   const v=video.current;if(!v)return;
   const update=()=>{
     setTime(v.currentTime);
     if(Number.isFinite(v.duration))setDuration(v.duration);
     const c=clipRef.current;
     if(c&&v.currentTime>=c.end){v.pause();v.currentTime=c.end;}
   };
   const initial=()=>{
     update();
     if(initialized.current)return;
     initialized.current=true;
     const q=new URLSearchParams(window.location.search);
     const start=Number(q.get("clip")),end=Number(q.get("end"));
     if(q.has("clip")&&q.has("end")&&Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end-start>=5&&end-start<=30&&(!v.duration||start<v.duration)){
       const c={start,end:v.duration?Math.min(end,v.duration):end};
       setActiveClip(c);clipRef.current=c;v.currentTime=start;
     }else if(q.has("t")){
       const t=Number(q.get("t"));
       if(Number.isFinite(t)&&t>=0&&(!v.duration||t<v.duration))v.currentTime=t;
     }
   };
   const q=new URLSearchParams(window.location.search);
   if(q.get("party")){setPartyId(q.get("party")!);setPanel("party");}
   if(v.readyState>=1)initial();
   v.addEventListener("loadedmetadata",initial);
   v.addEventListener("durationchange",update);
   v.addEventListener("timeupdate",update);
   v.addEventListener("seeked",update);
   return()=>{
     v.removeEventListener("loadedmetadata",initial);v.removeEventListener("durationchange",update);
     v.removeEventListener("timeupdate",update);v.removeEventListener("seeked",update);
   };
 },[video]);

 useEffect(()=>{
   if(!partyId){setParty(null);return;}
   let live=true,loading=false;
   const poll=async()=>{
     if(loading)return;loading=true;
     try{
       const d=await api("/api/video/"+postId+"?party="+encodeURIComponent(partyId)) as Party;
       if(!live)return;
       partyRef.current=d;setParty(d);
       const v=video.current;
       if(v&&!d.host)syncGuest(v,d,false);
     }catch(e){if(live)message(e);}
     finally{loading=false;}
   };
   void poll();
   const timer=setInterval(()=>{if(!document.hidden)void poll();},2500);
   return()=>{live=false;clearInterval(timer);};
 },[partyId,postId,video]);

 useEffect(()=>{
   const v=video.current;if(!v||!partyId)return;
   const sync=()=>{
     if(!partyRef.current?.host)return;
     api("/api/video/"+postId,{method:"POST",headers:{"content-type":"application/json"},
       body:JSON.stringify({action:"sync",party:partyId,position:v.currentTime,playing:!v.paused&&!v.ended})}).catch(message);
   };
   v.addEventListener("play",sync);v.addEventListener("pause",sync);v.addEventListener("seeked",sync);
   const timer=setInterval(()=>{if(!v.paused&&!document.hidden)sync();},10000);
   return()=>{v.removeEventListener("play",sync);v.removeEventListener("pause",sync);v.removeEventListener("seeked",sync);clearInterval(timer);};
 },[partyId,postId,video]);

 function syncGuest(v:HTMLVideoElement,d:Party,manual:boolean){
   const target=Number.isFinite(v.duration)?Math.min(d.position,v.duration):d.position;
   if(manual||Math.abs(v.currentTime-target)>2)v.currentTime=Math.max(0,target);
   if(d.playing&&v.paused)void v.play().catch(()=>setNote("Press Sync to party to start playing."));
   if(!d.playing&&!v.paused)v.pause();
 }

 async function upload(file:File|undefined){
   if(!file)return;
   setBusy(true);setNote("");
   try{
     if(!/\.(vtt|srt)$/i.test(file.name))throw new Error("Choose a .vtt or .srt captions file.");
     if(file.size>200000)throw new Error("Captions must be smaller than 200 KB.");
     const d=await post({action:"captions",captions:await file.text()});
     onCaptions(d.captions);setCaptionsOn(true);setNote("Captions saved.");
   }catch(e){message(e);}finally{setBusy(false);}
 }

 async function pip(){
   const v=video.current as (HTMLVideoElement&{webkitSetPresentationMode?:(mode:string)=>void;webkitSupportsPresentationMode?:(mode:string)=>boolean})|null;
   if(!v)return;
   try{
     if(document.pictureInPictureElement)await document.exitPictureInPicture();
     else if(document.pictureInPictureEnabled&&v.requestPictureInPicture)await v.requestPictureInPicture();
     else if(v.webkitSetPresentationMode)v.webkitSetPresentationMode("picture-in-picture");
     else setNote("Picture-in-picture isn't available in this browser. Try Mini player instead.");
   }catch(e){message(e);}
 }

 const currentChapter=[...chapters].reverse().find(c=>c.time<=time);
 return <div className="video-extras stack" onPointerUp={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
   <div className="video-timeline" aria-label="Video timeline">
     <input type="range" min={0} max={duration||1} step=".1" value={Math.min(time,duration||1)} onChange={e=>seek(Number(e.target.value))} aria-label="Seek video"/>
     <div className="timeline-marks">
       {duration>0?chapters.map(c=><button type="button" key={"ch"+c.time} className="chapter-mark" style={{left:Math.min(99,c.time/duration*100)+"%"}} title={formatTime(c.time)+" "+c.title} aria-label={"Chapter: "+c.title} onClick={()=>seek(c.time)}/>):null}
       {duration>0?markers.slice(0,100).map((c,i)=><button type="button" key={c.id+"-"+i} className="comment-mark" style={{left:Math.min(98,c.time/duration*100)+"%"}} title={formatTime(c.time)+" @"+c.username+": "+c.body} aria-label={"Comment at "+formatTime(c.time)+": "+c.body} onClick={()=>seek(c.time)}/>):null}
     </div>
     <div className="row video-time"><span>{formatTime(time)} / {formatTime(duration)}</span>{currentChapter?<strong>{currentChapter.title}</strong>:null}</div>
   </div>

   <div className="video-tools">
     <span className="badge" title="Someplace videos play without ads">✨ No ads</span>
     <button type="button" className={"btn sm"+(captionsOn?" primary":"")} aria-pressed={captionsOn} onClick={()=>{
       if(data.captions)setCaptionsOn(!captionsOn);
       else if(data.owner)setPanel("captions");
       else setNote("This video doesn't have captions yet.");
     }}>CC {captionsOn&&data.captions?"On":"Off"}</button>
     <select aria-label="Video quality" value={quality} onChange={e=>setQuality(e.target.value)}>
       <option value="original">Original quality</option>
       <option value="low">Data saver (360p)</option>
       <option value="very-low">Extra data saver (240p)</option>
     </select>
     <button type="button" className="btn sm" onClick={()=>void pip()}>Picture-in-picture</button>
     <button type="button" className="btn sm" onClick={()=>{
       const v=video.current;if(!v)return;
       window.dispatchEvent(new CustomEvent("someplace-mini-player",{detail:{src:v.currentSrc||src,postId,time:v.currentTime,captions:data.captions,cc:captionsOn,title}}));
       v.pause();
     }}>Mini player</button>
     <button type="button" className="btn sm" onClick={()=>{setPanel(panel==="clip"?"":"clip");setClipStart(Math.floor(Math.min(time,Math.max(0,duration-5))));}} disabled={duration>0&&duration<5}>✂️ Clip</button>
     <button type="button" className="btn sm" onClick={()=>setPanel(panel==="party"?"":"party")}>🍿 Watch party</button>
     <Link className="btn sm" href={"/compose?remix="+postId}>🎛️ Remix</Link>
     {data.owner?<button type="button" className="btn sm" onClick={()=>setPanel("captions")}>Upload captions</button>:null}
   </div>

   {activeClip?<div className="notice row">Playing clip {formatTime(activeClip.start)}–{formatTime(activeClip.end)}
     <button type="button" className="btn sm" onClick={()=>{seek(activeClip.start);void video.current?.play().catch(message);}}>Replay clip</button>
     <button type="button" className="btn sm" onClick={()=>{setActiveClip(null);const u=new URL(window.location.href);u.searchParams.delete("clip");u.searchParams.delete("end");window.history.replaceState(null,"",u);}}>Watch full video</button>
   </div>:null}

   {chapters.length?<details open><summary>Chapters</summary><div className="video-tools">{chapters.map(c=><button type="button" key={c.time} className={"btn sm"+(currentChapter?.time===c.time?" primary":"")} onClick={()=>seek(c.time)}>{formatTime(c.time)} {c.title}</button>)}</div></details>:null}

   {panel==="captions"&&data.owner?<div className="video-panel stack">
     <label>Caption file (.vtt or .srt)<input type="file" accept=".vtt,.srt,text/vtt,application/x-subrip" disabled={busy} onChange={e=>{void upload(e.target.files?.[0]);e.target.value="";}}/></label>
     {data.captions?<button type="button" className="btn sm" disabled={busy} onClick={async()=>{try{await post({action:"captions",remove:true});onCaptions("");setCaptionsOn(false);}catch(e){message(e);}}}>Remove captions</button>:null}
   </div>:null}

   {panel==="clip"?<div className="video-panel stack">
     <strong>Share a clip</strong>
     <div className="video-tools">
       <label>Start (seconds) <input type="number" min={0} max={Math.max(0,duration-5)} step="1" value={clipStart} onChange={e=>setClipStart(Number(e.target.value))}/></label>
       <label>Length (seconds) <input type="number" min={5} max={30} step="1" value={clipLength} onChange={e=>setClipLength(Number(e.target.value))}/></label>
       <button type="button" className="btn sm" onClick={()=>setClipStart(Math.floor(video.current?.currentTime??0))}>Use current time</button>
     </div>
     <button type="button" className="btn sm primary" onClick={()=>{
       if(!Number.isFinite(clipStart)||!Number.isFinite(clipLength)||clipStart<0||clipLength<5||clipLength>30||(duration&&clipStart+clipLength>duration+.01)){
         setNote("Choose a clip between 5 and 30 seconds that fits inside this video.");return;
       }
       const u=new URL("/post/"+postId,window.location.origin);
       u.searchParams.set("clip",String(clipStart));u.searchParams.set("end",String(clipStart+clipLength));
       setClipUrl(u.toString());void copy(u.toString());
     }}>Create clip link</button>
     {clipUrl?<input aria-label="Clip link" readOnly value={clipUrl} onFocus={e=>e.target.select()}/>:null}
   </div>:null}

   {panel==="party"?<div className="video-panel stack">
     <strong>Watch party</strong>
     {!partyId?<button type="button" className="btn sm primary" disabled={busy} onClick={async()=>{
       setBusy(true);
       try{
         const v=video.current;
         const d=await post({action:"create-party",position:v?.currentTime??0,playing:Boolean(v&&!v.paused)});
         setPartyId(d.id);
         const u=new URL(window.location.href);u.searchParams.set("party",d.id);window.history.replaceState(null,"",u);
       }catch(e){message(e);}finally{setBusy(false);}
     }}>Start a watch party</button>:<>
       <p className="muted" style={{margin:0}}>{party?.host?"You are the host. Play, pause, or seek to control the party.":"Join the host and watch together."}</p>
       <div className="video-tools">
         <button type="button" className="btn sm" onClick={()=>{const u=new URL("/post/"+postId,window.location.origin);u.searchParams.set("party",partyId);void copy(u.toString());}}>Copy invite link</button>
         {party&&!party.host?<button type="button" className="btn sm" onClick={async()=>{try{const d=await api("/api/video/"+postId+"?party="+partyId);if(video.current)syncGuest(video.current,d,true);}catch(e){message(e);}}}>Sync to party</button>:null}
         <button type="button" className="btn sm" onClick={()=>{setPartyId("");const u=new URL(window.location.href);u.searchParams.delete("party");window.history.replaceState(null,"",u);}}>Leave party</button>
       </div>
       <input aria-label="Watch party invite link" readOnly value={typeof window==="undefined"?"":window.location.origin+"/post/"+postId+"?party="+partyId}/>
       <div className="party-chat" aria-live="polite">{party?.messages.length?party.messages.map(m=><p key={m.id}><strong>@{m.username}</strong> {m.body}</p>):<p className="muted">No messages yet.</p>}</div>
       <form className="row" onSubmit={async e=>{e.preventDefault();if(!chat.trim())return;try{await post({action:"chat",party:partyId,message:chat});setChat("");setParty(await api("/api/video/"+postId+"?party="+partyId));}catch(err){message(err);}}}>
         <input aria-label="Watch party message" placeholder="Chat with the party" value={chat} maxLength={280} onChange={e=>setChat(e.target.value)}/>
         <button className="btn sm" type="submit">Send</button>
       </form>
     </>}
   </div>:null}

   <details>
     <summary>Comments on the timeline ({markers.length})</summary>
     <form className="video-tools" onSubmit={async e=>{
       e.preventDefault();if(!comment.trim())return;
       const body="["+formatTime(video.current?.currentTime??0)+"] "+comment.trim();
       try{
         const d=await api("/api/posts/"+postId+"/comments",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({body})});
         setAdded(a=>[...a,{id:d.id,body,username:"you"}]);setComment("");setNote("Comment added. Reload to see it in the comments list.");
       }catch(err){message(err);}
     }}>
       <input aria-label="Timestamp comment" placeholder={"Comment at "+formatTime(time)} value={comment} maxLength={280} onChange={e=>setComment(e.target.value)}/>
       <button className="btn sm" type="submit">Add at current time</button>
     </form>
     {markers.map((c,i)=><button type="button" className="timeline-comment" key={c.id+i} onClick={()=>seek(c.time)}><strong>{formatTime(c.time)}</strong> @{c.username}: {c.body}</button>)}
   </details>

   {data.original?<p style={{margin:0}}>Remix of <Link href={"/post/"+data.original.id}><u>{data.original.title||"original video"}</u></Link> by @{data.original.username}</p>:null}
   {data.remixes.length?<details><summary>Remixes ({data.remixes.length})</summary>{data.remixes.map(r=><p key={r.id}><Link href={"/post/"+r.id}>{r.title||"Untitled remix"} · @{r.username}</Link></p>)}</details>:null}
   {note?<p role="status" className="muted" style={{margin:0,overflowWrap:"anywhere"}}>{note}</p>:null}
 </div>;
}
