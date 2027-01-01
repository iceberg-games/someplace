"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getMyPersonalization, type MyPersonalization } from "@/lib/personal-client";

const UNLOCK="someplace-profile-song-unlocked";
const prefs={volume:.55,muted:false};
let loaded=false;
function loadPrefs(){
 if(loaded)return;
 loaded=true;
 try{
   const v=localStorage.getItem("someplace-profile-song-volume");
   if(v!==null&&Number.isFinite(Number(v)))prefs.volume=Math.max(0,Math.min(1,Number(v)));
   prefs.muted=localStorage.getItem("someplace-profile-song-muted")==="true";
 }catch{}
}
function remember(){
 try{sessionStorage.setItem(UNLOCK,"true");}catch{}
 unlocked=true;
}
let unlocked=false;
function isUnlocked(){
 try{return unlocked||sessionStorage.getItem(UNLOCK)==="true";}catch{return unlocked;}
}

export function ProfileSong({songId,username}:{songId:string;username:string}){
 const path=usePathname();
 const audio=useRef<HTMLAudioElement|null>(null);
 const fadeTimer=useRef<ReturnType<typeof setInterval>|null>(null);
 const [playing,setPlaying]=useState(false);
 const [blocked,setBlocked]=useState(false);
 const [volume,setVolume]=useState(.55);
 const [muted,setMuted]=useState(false);
 const [expanded,setExpanded]=useState(false);
 let current="";
 try{current=decodeURIComponent(path.split("/")[2]||"").toLowerCase();}catch{}
 const active=path.startsWith("/u/")&&current===username.toLowerCase();

 useEffect(()=>{
   if(!active||!songId)return;
   loadPrefs();
   setVolume(prefs.volume);setMuted(prefs.muted);
   const a=new Audio("/api/media/"+songId);
   a.loop=true;a.preload="auto";
   a.volume=prefs.volume;a.muted=prefs.muted;
   audio.current=a;
   let disposed=false;
   let userPaused=false;
   const onPlay=()=>{if(!disposed){setPlaying(true);setBlocked(false);}};
   const onPause=()=>{if(!disposed)setPlaying(false);};
   const onError=()=>{if(!disposed){setPlaying(false);setBlocked(false);}};
   a.addEventListener("play",onPlay);a.addEventListener("pause",onPause);a.addEventListener("error",onError);

   const start=()=>{
     if(disposed)return;
     const p=a.play();
     if(p)p.then(()=>{if(!disposed)setBlocked(false);}).catch(()=>{
       if(!disposed&&!userPaused)setBlocked(true);
     });
   };
   const otherPlay=(e:Event)=>{
     const target=e.target;
     if(target instanceof HTMLMediaElement&&target!==a){
       if(target instanceof HTMLAudioElement||(target instanceof HTMLVideoElement&&!target.muted)){
         userPaused=true;a.pause();setBlocked(false);
       }
     }
   };
   document.addEventListener("play",otherPlay,true);

   // A previous click in this browser session unlocks audio. If the browser
   // still restricts playback after a reload, the next interaction resumes it.
   const interaction=(e:Event)=>{
     if(!e.isTrusted||disposed||userPaused||!isUnlocked()||!a.paused)return;
     if(e.target instanceof Element&&e.target.closest(".profile-song-player,a[href]"))return;
     if(autoEnabled)start();
   };
   let autoEnabled=true;
   let initialized=false;
   const apply=(d:MyPersonalization|null)=>{
     if(disposed)return;
     let enabled=d?d.settings.autoplayProfileSongs!==false:true;
     if(!d?.signedIn){
       try{if(localStorage.getItem("someplace-profile-song-autoplay")==="false")enabled=false;}catch{}
     }
     if(initialized&&enabled===autoEnabled)return;
     initialized=true;autoEnabled=enabled;
     if(enabled){if(!userPaused&&a.paused)start();}
     else{a.pause();setBlocked(false);}
   };
   getMyPersonalization().then(apply).catch(()=>apply(null));
   const changed=(e:Event)=>apply((e as CustomEvent<MyPersonalization>).detail);
   window.addEventListener("someplace-personalization",changed);
   document.addEventListener("pointerup",interaction);
   document.addEventListener("keydown",interaction);

   const leave=()=>{a.pause();};
   window.addEventListener("pagehide",leave);
   return()=>{
     disposed=true;
     document.removeEventListener("play",otherPlay,true);
     document.removeEventListener("pointerup",interaction);
     document.removeEventListener("keydown",interaction);
     window.removeEventListener("someplace-personalization",changed);
     window.removeEventListener("pagehide",leave);
     a.removeEventListener("play",onPlay);a.removeEventListener("pause",onPause);a.removeEventListener("error",onError);
     if(audio.current===a)audio.current=null;
     setPlaying(false);setBlocked(false);
     const finish=()=>{a.pause();a.removeAttribute("src");a.load();};
     if(a.paused)finish();
     else{
       const initial=a.volume;
       let step=0;
       const timer=setInterval(()=>{
         step++;
         a.volume=Math.max(0,initial*(1-step/8));
         if(step>=8){clearInterval(timer);finish();}
       },50);
     }
   };
 },[songId,username,active]);

 function play(){
   remember();
   const a=audio.current;if(!a)return;
   document.querySelectorAll<HTMLAudioElement>("audio").forEach(el=>{if(el!==a)el.pause();});
   void a.play().then(()=>setBlocked(false)).catch(()=>setBlocked(true));
 }
 function toggle(){
   const a=audio.current;if(!a)return;
   if(a.paused)play();else a.pause();
 }
 function changeVolume(v:number){
   prefs.volume=v;setVolume(v);
   prefs.muted=false;setMuted(false);
   if(audio.current){audio.current.volume=v;audio.current.muted=false;}
   try{localStorage.setItem("someplace-profile-song-volume",String(v));localStorage.setItem("someplace-profile-song-muted","false");}catch{}
 }
 function toggleMute(){
   prefs.muted=!prefs.muted;setMuted(prefs.muted);
   if(audio.current)audio.current.muted=prefs.muted;
   try{localStorage.setItem("someplace-profile-song-muted",String(prefs.muted));}catch{}
 }
 if(!active)return null;
 const showVolume=expanded||playing;
 return <div className="profile-song-player" aria-label="Profile song player">
   {blocked?<button type="button" className="profile-song-start" onClick={play}>▶ Tap to play song</button>:
    <button type="button" className="profile-song-start" onClick={toggle} aria-label={playing?"Pause profile song":"Play profile song"}>
      {playing?"⏸":"▶"} 🎵 <span>Profile song</span>
    </button>}
   {showVolume?<>
     <button type="button" onClick={toggleMute} aria-label={muted?"Unmute profile song":"Mute profile song"} aria-pressed={muted}>{muted||volume===0?"🔇":"🔊"}</button>
     <input type="range" min="0" max="1" step=".05" value={volume} onChange={e=>changeVolume(Number(e.target.value))} aria-label="Profile song volume"/>
   </>:<button type="button" onClick={()=>setExpanded(true)} aria-label="Show profile song volume controls">{muted?"🔇":"🔊"}</button>}
 </div>;
}
