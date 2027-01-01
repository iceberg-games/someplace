"use client";

import { usePathname } from "next/navigation";
import { useNewYearSite } from "./NewYearSiteTheme";
import { useEffect, useState } from "react";
import {
  AESTHETICS, DEFAULT_PERSONALIZATION, FONT_PAIRS, POST_BACKGROUNDS, paletteVars,
  readableText, type Personalization, type PublicPersonalization,
} from "@/lib/personalization";
import { applyIconLinks, getMyPersonalization, playNotificationSound, type MyPersonalization } from "@/lib/personal-client";
import { BackgroundScene, useCursorTrail } from "./PersonalEffects";

type PostStyle = { background: string };
const postCache=new Map<string,PostStyle>();

function setVars(el:HTMLElement,vars:Record<string,string>){
  for(const [k,v] of Object.entries(vars)){
    if(el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v);
  }
}

export function PersonalizationRuntime(){
  const path=usePathname();
  const newYearSite=useNewYearSite();
  const [mine,setMine]=useState<MyPersonalization|null>(null);
  const [profile,setProfile]=useState<{username:string;settings:PublicPersonalization}|null>(null);
  const profileName=path.startsWith("/u/")?decodeURIComponentSafe(path.split("/")[2]||"").toLowerCase():"";

  useEffect(()=>{
    let live=true;
    getMyPersonalization().then(d=>{if(live)setMine(d);}).catch(()=>{});
    const update=(e:Event)=>setMine((e as CustomEvent<MyPersonalization>).detail);
    window.addEventListener("someplace-personalization",update);
    return()=>{live=false;window.removeEventListener("someplace-personalization",update);};
  },[]);

  // Signing in and signing out usually reloads the page; refresh when leaving login pages too.
  useEffect(()=>{
    let live=true;
    const t=setTimeout(()=>{
      getMyPersonalization().then(d=>{if(live)setMine(d);}).catch(()=>{});
    },0);
    return()=>{live=false;clearTimeout(t);};
  },[path]);

  useEffect(()=>{
    let live=true;
    setProfile(null);
    if(!profileName)return;
    const load=()=>fetch("/api/personalization?username="+encodeURIComponent(profileName),{credentials:"same-origin",cache:"no-store"})
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(live&&d)setProfile(d);}).catch(()=>{});
    void load();
    const changed=()=>{void load();};
    window.addEventListener("someplace-personalization",changed);
    return()=>{live=false;window.removeEventListener("someplace-personalization",changed);};
  },[profileName]);

  const own=mine?.settings??DEFAULT_PERSONALIZATION;
  const activeProfile=profile&&profile.username.toLowerCase()===profileName?profile:null;
  const active:Pick<Personalization,keyof PublicPersonalization>=activeProfile?.settings??own;
  const trail=activeProfile?activeProfile.settings.trail:own.trail;
  // The newer trails are profile-specific.
  useCursorTrail(activeProfile?trail:"none");

  useEffect(()=>{
    if(!mine)return;
    applyIconLinks(mine.settings.icon);
    try{localStorage.setItem("someplace_video_quality",mine.settings.quality);}catch{}
  },[mine]);

  useEffect(()=>{
    const root=document.documentElement;
    const surfaceSelector=".profile-surface";
    const pending=new Set<string>();
    let timer:ReturnType<typeof setTimeout>|null=null;
    let disposed=false;
    let baseTitle="";
    let writtenTitle="";

    root.dataset.personalLoading=own.loading;
    root.dataset.personalQuality=own.quality;
    const globalAesthetic=!profileName&&path!=="/settings"?own.aesthetic:"none";
    const globalPalette=paletteVars(globalAesthetic);
    // Keep settings itself readable using the selected aesthetic as well.
    const allPalette=!profileName?paletteVars(own.aesthetic):globalPalette;
    for(const k of ["--bg","--bg-to","--surface","--text","--muted","--accent","--button","--button-text","--border","--radius"]){
      if(allPalette[k])root.style.setProperty("data-unused","0");
    }
    root.style.removeProperty("data-unused");

    const font=FONT_PAIRS[active.font];
    const blob=(color:string)=>color?{bg:color,fg:readableText(color)}:{bg:"",fg:""};

    function apply(){
      if(disposed)return;
      // Set global aesthetic through a separate stylesheet-independent data attribute.
      if(!profileName&&own.aesthetic!=="none")root.dataset.personalAesthetic=own.aesthetic;
      else delete root.dataset.personalAesthetic;

      document.querySelectorAll<HTMLElement>(surfaceSelector).forEach(s=>{
        const p=activeProfile?.settings;
        if(!p)return;
        if(s.dataset.personalProfile!==profileName)s.dataset.personalProfile=profileName;
        if(s.dataset.entrance!==p.entrance)s.dataset.entrance=p.entrance;
        if(s.dataset.personalScene!==p.scene)s.dataset.personalScene=p.scene;
        if(s.dataset.aesthetic!==p.aesthetic)s.dataset.aesthetic=p.aesthetic;
        for(const k of Object.keys(paletteVars("minimal"))){
          const v=paletteVars(p.aesthetic)[k];
          if(v){if(s.style.getPropertyValue(k)!==v)s.style.setProperty(k,v);}
          else if(s.style.getPropertyValue(k))s.style.removeProperty(k);
        }
        const bg=paletteVars(p.aesthetic)["--bg"];
        const background=bg||"";
        if(background&&s.style.backgroundColor!==background){
          // A temporary element normalizes the color for comparison.
          s.style.backgroundColor=background;
        }else if(!background&&s.style.backgroundColor)s.style.backgroundColor="";
        const color=paletteVars(p.aesthetic)["--text"]||"";
        if(color){if(s.getAttribute("data-aesthetic-text")!==color){s.style.color=color;s.setAttribute("data-aesthetic-text",color);}}
        else if(s.hasAttribute("data-aesthetic-text")){s.style.removeProperty("color");s.removeAttribute("data-aesthetic-text");}
        const f=FONT_PAIRS[p.font];
        if(f)setVars(s,{"--font-ui":f.ui,"--font-display":f.display});
        else{s.style.removeProperty("--font-ui");s.style.removeProperty("--font-display");}
        if(s.dataset.personalFont!==p.font)s.dataset.personalFont=p.font;
      });

      if(!profileName&&font){
        root.dataset.personalFont=own.font;
      }else delete root.dataset.personalFont;

      const bubbles=document.querySelector<HTMLElement>(".chat-log");
      if(bubbles){
        if(bubbles.dataset.chatStyle!==own.chatStyle)bubbles.dataset.chatStyle=own.chatStyle;
        const a=blob(own.chatMine),b=blob(own.chatTheirs);
        if(a.bg)setVars(bubbles,{"--chat-mine":a.bg,"--chat-mine-text":a.fg});
        else{bubbles.style.removeProperty("--chat-mine");bubbles.style.removeProperty("--chat-mine-text");}
        if(b.bg)setVars(bubbles,{"--chat-theirs":b.bg,"--chat-theirs-text":b.fg});
        else{bubbles.style.removeProperty("--chat-theirs");bubbles.style.removeProperty("--chat-theirs-text");}
        const hasMine=a.bg?"true":"false",hasTheirs=b.bg?"true":"false";
        if(bubbles.dataset.chatMine!==hasMine)bubbles.dataset.chatMine=hasMine;
        if(bubbles.dataset.chatTheirs!==hasTheirs)bubbles.dataset.chatTheirs=hasTheirs;
      }

      document.querySelectorAll<HTMLElement>("[data-personal-post]").forEach(el=>{
        const id=el.dataset.personalPost!;
        const cached=postCache.get(id);
        if(cached){
          if(el.dataset.postBg!==cached.background)el.dataset.postBg=cached.background;
        }else if(!inflight.has(id))pending.add(id);
      });

      const title=active.tabTitle||active.tabEmoji?[active.tabEmoji,active.tabTitle||baseTitle||"Someplace"].filter(Boolean).join(" "):"";
      if(title){
        if(document.title!==writtenTitle||!baseTitle){
          if(document.title!==writtenTitle)baseTitle=document.title;
        }
        const desired=[active.tabEmoji,active.tabTitle||baseTitle||"Someplace"].filter(Boolean).join(" ");
        if(document.title!==desired)document.title=desired;
        writtenTitle=desired;
      }else if(writtenTitle){
        if(document.title===writtenTitle&&baseTitle)document.title=baseTitle;
        writtenTitle="";
      }
    }

    const inflight=new Set<string>();
    async function flush(){
      if(!pending.size||disposed)return;
      const ids=[...pending].slice(0,100);ids.forEach(id=>{pending.delete(id);inflight.add(id);});
      try{
        const r=await fetch("/api/personalization?posts="+ids.join(","),{credentials:"same-origin",cache:"no-store"});
        if(r.ok){
          const d=await r.json() as {posts:Record<string,PostStyle>};
          ids.forEach(id=>postCache.set(id,{background:d.posts[id]?.background??"default"}));
        }else ids.forEach(id=>postCache.set(id,{background:"default"}));
      }catch{ids.forEach(id=>postCache.set(id,{background:"default"}));}
      ids.forEach(id=>inflight.delete(id));
      apply();
      if(pending.size)void flush();
    }
    const schedule=()=>{
      if(timer)return;
      timer=setTimeout(()=>{timer=null;apply();void flush();},80);
    };
    const invalidate=()=>{
      postCache.clear();
      schedule();
    };
    const updatePost=(e:Event)=>{
      const d=(e as CustomEvent<{id:string;background:string}>).detail;
      postCache.set(d.id,{background:d.background});schedule();
    };
    const observer=new MutationObserver((records)=>{
      // Ignore changes caused only by cursor particles.
      if(records.every(r=>r.type==="childList"&&[...Array.from(r.addedNodes),...Array.from(r.removedNodes)].every(n=>n instanceof HTMLElement&&(n.classList.contains("personal-trail")||n.classList.contains("cursor-spark")))))return;
      schedule();
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true});
    const headObserver=new MutationObserver(()=>{
      if(mine)applyIconLinks(mine.settings.icon);
      schedule();
    });
    headObserver.observe(document.head,{childList:true,subtree:true,characterData:true});
    window.addEventListener("someplace-post-style",updatePost);
    window.addEventListener("someplace-personalization",invalidate);
    apply();void flush();

    // Add a loading indicator to simple loading messages.
    const loadingObserver=new MutationObserver(()=>decorateLoading());
    function decorateLoading(){
      if(own.loading==="default"||own.loading==="none")return;
      document.querySelectorAll<HTMLElement>("main p").forEach(p=>{
        if(p.children.length===0&&/^Loading(?:\s[^.]+)?(?:\.\.\.|…)$/.test((p.textContent||"").trim())){
          const s=document.createElement("span");s.className="loading-pixels";s.innerHTML="<i></i><i></i><i></i>";p.prepend(s);
        }
      });
    }
    loadingObserver.observe(document.body,{childList:true,subtree:true});
    decorateLoading();

    void allPalette;
    return()=>{
      disposed=true;observer.disconnect();headObserver.disconnect();loadingObserver.disconnect();
      if(timer)clearTimeout(timer);
      window.removeEventListener("someplace-post-style",updatePost);
      window.removeEventListener("someplace-personalization",invalidate);
      if(writtenTitle&&document.title===writtenTitle&&baseTitle)document.title=baseTitle;
      delete root.dataset.personalAesthetic;
      delete root.dataset.personalFont;
    };
  },[mine,own,active,activeProfile,profileName,path]);

  useEffect(()=>{
    if(!mine?.signedIn||own.sound==="off")return;
    let previous:number|null=null,live=true;
    // Unlock audio after the first user gesture, as required by mobile browsers.
    let unlocked=false;
    const unlock=()=>{unlocked=true;};
    window.addEventListener("pointerdown",unlock,{passive:true});
    window.addEventListener("keydown",unlock);
    const poll=async()=>{
      if(document.hidden)return;
      try{
        const r=await fetch("/api/personalization/unread",{credentials:"same-origin",cache:"no-store"});
        if(!r.ok)return;
        const d=await r.json() as {latest?:string};
        const latest=d.latest?new Date(d.latest).getTime():0;
        if(live&&previous!==null&&latest>previous&&unlocked)playNotificationSound(own.sound);
        previous=latest;
      }catch{}
    };
    void poll();
    const timer=setInterval(()=>void poll(),15000);
    return()=>{live=false;clearInterval(timer);window.removeEventListener("pointerdown",unlock);window.removeEventListener("keydown",unlock);};
  },[mine?.signedIn,own.sound]);

  return !newYearSite&&!profileName&&own.applySceneEverywhere?<BackgroundScene scene={own.scene} fixed/>:null;
}

function decodeURIComponentSafe(s:string){try{return decodeURIComponent(s);}catch{return s;}}
void AESTHETICS;
void POST_BACKGROUNDS;
