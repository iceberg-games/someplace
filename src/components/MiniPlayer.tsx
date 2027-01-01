"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";

export type MiniVideo={src:string;postId:string;time:number;captions?:string;cc?:boolean;title?:string};
export function MiniPlayer(){
 const [mini,setMini]=useState<MiniVideo|null>(null);
 const ref=useRef<HTMLVideoElement|null>(null);
 const [track,setTrack]=useState("");
 useEffect(()=>{
   const open=(e:Event)=>setMini((e as CustomEvent<MiniVideo>).detail);
   window.addEventListener("someplace-mini-player",open);
   return()=>window.removeEventListener("someplace-mini-player",open);
 },[]);
 useEffect(()=>{
   if(!mini?.captions){setTrack("");return;}
   const url=URL.createObjectURL(new Blob([mini.captions],{type:"text/vtt"}));
   setTrack(url);return()=>URL.revokeObjectURL(url);
 },[mini]);
 useEffect(()=>{
   const v=ref.current;
   if(!v)return;
   for(let i=0;i<v.textTracks.length;i++)v.textTracks[i].mode=mini?.cc?"showing":"disabled";
 },[track,mini]);
 if(!mini)return null;
 return <aside className="persistent-mini-player" aria-label="Mini video player">
   <div className="row" style={{justifyContent:"space-between",padding:"5px 8px"}}>
     <Link href={"/post/"+mini.postId+"?t="+Math.floor(ref.current?.currentTime??mini.time)} onClick={()=>setMini(null)}>↗ Open video</Link>
     <button type="button" className="btn sm" aria-label="Close mini player" onClick={()=>setMini(null)}>✕</button>
   </div>
   <video ref={ref} src={mini.src} controls playsInline autoPlay
     onLoadedMetadata={()=>{
       const v=ref.current;if(!v)return;
       v.currentTime=mini.time;
       void v.play().catch(()=>{});
     }}>
     {track?<track kind="subtitles" src={track} srcLang="en" label="Captions" default={mini.cc}/>:null}
   </video>
 </aside>;
}
