"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getMyPersonalization, type MyPersonalization } from "@/lib/personal-client";

export function useGameViolencePrefs() {
  const [prefs,setPrefs]=useState({show:false,hide:false});
  useEffect(()=>{
    let live=true;
    const apply=(d:MyPersonalization)=>{if(live)setPrefs({show:Boolean(d.settings.showGameViolence),hide:Boolean(d.settings.hideGameViolence)});};
    getMyPersonalization().then(apply).catch(()=>{});
    const on=(e:Event)=>apply((e as CustomEvent<MyPersonalization>).detail);
    window.addEventListener("someplace-personalization",on);
    return()=>{live=false;window.removeEventListener("someplace-personalization",on);};
  },[]);
  return prefs;
}

export function GameViolenceGate({active,postId,children,short=false,onReveal}:{active?:boolean;postId:string;children:ReactNode;short?:boolean;onReveal?:()=>void}) {
  const prefs=useGameViolencePrefs();
  const [revealed,setRevealed]=useState<string|null>(null);
  const ref=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{
    const on=(e:Event)=>{if((e as CustomEvent<string>).detail===postId)setRevealed(postId);};
    window.addEventListener("someplace-reveal-game",on);
    return()=>window.removeEventListener("someplace-reveal-game",on);
  },[postId]);
  const hidden=Boolean(active&&!prefs.show&&revealed!==postId);
  useEffect(()=>{
    if(!hidden||!ref.current)return;
    const el=ref.current;
    const stop=(e:Event)=>{if(e.target instanceof HTMLMediaElement)e.target.pause();};
    el.querySelectorAll<HTMLMediaElement>("video,audio").forEach(v=>v.pause());
    el.addEventListener("play",stop,true);
    return()=>el.removeEventListener("play",stop,true);
  },[hidden]);
  if(!active)return <>{children}</>;
  if(prefs.hide)return <div className={"card notice"+(short?" game-short-hidden":"")}>This Game violence post is hidden by your settings.</div>;
  const reveal=(e:React.SyntheticEvent)=>{
    e.preventDefault();e.stopPropagation();
    setRevealed(postId);
    window.dispatchEvent(new CustomEvent("someplace-reveal-game",{detail:postId}));
    onReveal?.();
  };
  return <div className={"game-gate"+(short?" game-gate-short":"")}>
    <span className="badge game-violence-label">🎮 Game violence</span>
    <div className={"game-gate-inner"+(hidden?" is-hidden":"")}>
      <div ref={ref} className="game-gate-content" aria-hidden={hidden||undefined} inert={hidden||undefined}>{children}</div>
      {hidden?<div className="game-warning" onClick={e=>{e.preventDefault();e.stopPropagation();}} onDoubleClick={e=>{e.preventDefault();e.stopPropagation();}}>
        <div>
          <strong>⚠️ Game violence</strong>
          <p>This video game content may include violence, blood, or gore.</p>
          <button type="button" className="btn sm primary" onClick={reveal}>Tap to view</button>
        </div>
      </div>:null}
    </div>
  </div>;
}

/** Blur sensitive thumbnails that appear outside the main post components. */
export function SensitiveMediaGuard(){
 const prefs=useGameViolencePrefs();
 useEffect(()=>{
   const cache=new Map<string,boolean>();
   const pending=new Set<string>();
   let timer:ReturnType<typeof setTimeout>|null=null, disposed=false;
   const mark=async()=>{
     if(disposed)return;
     const ids=[...pending].slice(0,100);ids.forEach(id=>pending.delete(id));
     if(ids.length){
       try{
         const r=await fetch("/api/game-violence?media="+ids.join(","),{credentials:"same-origin"});
         if(r.ok){const d=await r.json() as {sensitive:string[]};ids.forEach(id=>cache.set(id,d.sensitive.includes(id)));}
       }catch{}
     }
     scan(false);
     if(pending.size&&!disposed)schedule();
   };
   const schedule=()=>{if(!timer)timer=setTimeout(()=>{timer=null;void mark();},80);};
   const scan=(fetchNew=true)=>{
     document.querySelectorAll<HTMLImageElement|HTMLVideoElement|HTMLAudioElement>("img,video,audio").forEach(el=>{
       const src=el.getAttribute("src")||"";
       const m=/^\/api\/media\/([0-9a-f-]{36})/i.exec(src);
       if(!m)return;
       const id=m[1];
       if(el.closest(".game-gate")){
         el.classList.remove("sensitive-unguarded","sensitive-hide");
         return;
       }
       if(!cache.has(id)){if(fetchNew){pending.add(id);schedule();}return;}
       const sensitive=Boolean(cache.get(id));
       el.classList.toggle("sensitive-unguarded",sensitive&&!prefs.show&&!prefs.hide);
       el.classList.toggle("sensitive-hide",sensitive&&prefs.hide);
       if(sensitive&&!prefs.show){
         el.setAttribute("title","Game violence — open the post to view");
         if(el instanceof HTMLMediaElement)el.pause();
       }else if(el.getAttribute("title")==="Game violence — open the post to view")el.removeAttribute("title");
     });
   };
   const obs=new MutationObserver(()=>scan());
   obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});
   const play=(e:Event)=>{
     if(e.target instanceof HTMLMediaElement&&(e.target.classList.contains("sensitive-unguarded")||e.target.classList.contains("sensitive-hide")))e.target.pause();
   };
   document.addEventListener("play",play,true);
   scan();
   return()=>{disposed=true;obs.disconnect();if(timer)clearTimeout(timer);document.removeEventListener("play",play,true);};
 },[prefs.show,prefs.hide]);
 return null;
}
