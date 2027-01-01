"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { api } from "@/lib/client";
import type { Post } from "./PostCard";

type Original={post:Post;viewer?:{id:string;username:string;isAdmin:boolean}|null};

export function RemixComposer({id,onAttach}:{id:string;onAttach:(file:File)=>void}){
 const [original,setOriginal]=useState<Original|null>(null);
 const [error,setError]=useState("");
 const [effect,setEffect]=useState("mirror");
 const [recording,setRecording]=useState(false);
 const [status,setStatus]=useState("");
 const active=useRef<(()=>void)|null>(null);
 useEffect(()=>{
   let live=true;
   api("/api/posts/"+id).then(d=>{if(live)setOriginal(d);}).catch(e=>{if(live)setError(e.message);});
   return()=>{live=false;active.current?.();};
 },[id]);
 const post=original?.post;
 const media=post?.media.find(m=>m.kind==="video");
 const reusable=Boolean(media&&post&&(media.allowDownload||original?.viewer?.username===post.author.username));

 async function loadOriginal(){
   const r=await fetch("/api/media/"+media!.id);
   if(!r.ok)throw new Error("Could not load the original video.");
   return await r.blob();
 }

 async function attachOriginal(){
   try{
     const blob=await loadOriginal();
     const ext=blob.type.includes("webm")?"webm":"mp4";
     onAttach(new File([blob],"remix."+ext,{type:blob.type||"video/mp4"}));
     setStatus("Original video attached. You can publish it as a remix or choose your own video.");
   }catch(e){setError(e instanceof Error?e.message:"Could not attach video.");}
 }

 async function makeEffect(){
   setError("");setRecording(true);setStatus("Preparing remix…");
   let url="",audioContext:AudioContext|null=null,raf=0;
   const v=document.createElement("video");
   v.playsInline=true;
   let recorder:MediaRecorder|null=null;
   let stream:MediaStream|null=null;
   try{
     if(typeof MediaRecorder==="undefined")throw new Error("This browser cannot record remix effects. Upload your own remix video instead.");
     const blob=await loadOriginal();url=URL.createObjectURL(blob);v.src=url;
     await new Promise<void>((resolve,reject)=>{v.onloadeddata=()=>resolve();v.onerror=()=>reject(new Error("Could not read the original video."));});
     if(v.duration>120)throw new Error("Effect remixes work with videos up to 2 minutes. Upload your own edited video instead.");
     const canvas=document.createElement("canvas");
     const scale=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight));
     canvas.width=Math.max(2,Math.round(v.videoWidth*scale/2)*2);
     canvas.height=Math.max(2,Math.round(v.videoHeight*scale/2)*2);
     const c=canvas.getContext("2d")!;
     stream=canvas.captureStream(30);
     try{
       audioContext=new AudioContext();
       const source=audioContext.createMediaElementSource(v);
       const dest=audioContext.createMediaStreamDestination();
       source.connect(dest);
       dest.stream.getAudioTracks().forEach(t=>stream!.addTrack(t));
       await audioContext.resume();
     }catch{v.muted=true;}
     const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
     recorder=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:1800000}:undefined);
     const rec=recorder;
     const chunks:Blob[]=[];
     let cancelled=false;
     const done=new Promise<void>((resolve,reject)=>{
       rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
       rec.onerror=()=>reject(new Error("Recording the remix failed."));
       rec.onstop=()=>resolve();
     });
     const stop=()=>{if(rec.state!=="inactive")rec.stop();};
     active.current=()=>{cancelled=true;stop();};
     v.onended=stop;
     const draw=()=>{
       c.save();c.clearRect(0,0,canvas.width,canvas.height);
       if(effect==="mirror"){c.translate(canvas.width,0);c.scale(-1,1);}
       if(effect==="rainbow")c.filter="hue-rotate("+Math.round(v.currentTime*90)+"deg) saturate(1.4)";
       if(effect==="zoom"){
         c.drawImage(v,v.videoWidth*.12,v.videoHeight*.12,v.videoWidth*.76,v.videoHeight*.76,0,0,canvas.width,canvas.height);
       }else c.drawImage(v,0,0,canvas.width,canvas.height);
       c.restore();
       raf=requestAnimationFrame(draw);
     };
     draw();rec.start(500);await v.play();
     let progress=0;
     const timer=setInterval(()=>{
       progress=Math.floor(v.currentTime);
       setStatus("Making remix… "+progress+" / "+Math.ceil(v.duration)+" seconds. Keep this page open.");
     },500);
     try{await done;}finally{clearInterval(timer);}
     if(cancelled)return;
     const type=(rec.mimeType||mime||"video/webm").split(";")[0];
     const result=new Blob(chunks,{type});
     if(!result.size)throw new Error("The remix recording was empty.");
     onAttach(new File([result],"remix."+(type.includes("mp4")?"mp4":"webm"),{type}));
     setStatus("Your remix is attached! Press Publish when you're ready.");
   }catch(e){setError(e instanceof Error?e.message:"Could not make the remix.");setStatus("");}
   finally{
     cancelAnimationFrame(raf);v.pause();stream?.getTracks().forEach(t=>t.stop());
     if(url)URL.revokeObjectURL(url);
     if(audioContext)void audioContext.close().catch(()=>{});
     active.current=null;setRecording(false);
   }
 }

 return <div className="notice stack">
   <strong>🎛️ Make a remix</strong>
   {post?<p style={{margin:0}}>Original: <Link href={"/post/"+post.id}><u>{post.title||"Watch original video"}</u></Link> by @{post.author.username}. Upload your own video below, or {reusable?"create a version with an effect.":"make a response video."}</p>:<p style={{margin:0}}>{error?"Original video unavailable.":"Loading original video…"}</p>}
   {reusable?<>
     <label>Effect <select value={effect} disabled={recording} onChange={e=>setEffect(e.target.value)}>
       <option value="mirror">Mirror</option><option value="rainbow">Rainbow colors</option><option value="zoom">Zoom in</option>
     </select></label>
     <div className="row">
       <button className="btn sm primary" type="button" disabled={recording} onClick={()=>void makeEffect()}>Create remix with effect</button>
       <button className="btn sm" type="button" disabled={recording} onClick={()=>void attachOriginal()}>Use original video</button>
     </div>
   </>:null}
   {status?<p role="status" style={{margin:0}}>{status}</p>:null}
   {error?<p role="alert" className="danger">{error}</p>:null}
 </div>;
}
