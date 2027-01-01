"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

type SceneApi = {
  draw: (canvas: HTMLCanvasElement, scene: string, time: number) => void;
  pick: () => string;
  captions: Record<string, string>;
};
type OfflineWindow = Window & { SomeplaceOfflineScenes?: SceneApi };
let loading: Promise<SceneApi> | null = null;

function loadScenes(): Promise<SceneApi> {
  const w=window as OfflineWindow;
  if(w.SomeplaceOfflineScenes)return Promise.resolve(w.SomeplaceOfflineScenes);
  if(loading)return loading;
  loading=new Promise<SceneApi>((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="/offline-scenes.js";
    script.async=true;
    script.onload=()=>{
      if(w.SomeplaceOfflineScenes)resolve(w.SomeplaceOfflineScenes);
      else{loading=null;script.remove();reject(new Error("Offline scenes unavailable"));}
    };
    script.onerror=()=>{loading=null;script.remove();reject(new Error("Offline scenes unavailable"));};
    document.head.appendChild(script);
  });
  return loading;
}

// Load while online so the scenes are also available if the connection drops later.
export function preloadOfflineScenes(){
  void loadScenes().catch(()=>{});
}

export function OfflineScreen({original}:{original:ReactNode}){
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const [choice,setChoice]=useState<{api:SceneApi;scene:string}|null>(null);
  useEffect(()=>{
    let live=true;
    const cached=(window as OfflineWindow).SomeplaceOfflineScenes;
    if(cached)setChoice({api:cached,scene:cached.pick()});
    else loadScenes().then(api=>{if(live)setChoice({api,scene:api.pick()});}).catch(()=>{});
    return()=>{live=false;};
  },[]);
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas||!choice||choice.scene==="original")return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    choice.api.draw(canvas,choice.scene,reduced?4200:0);
    if(reduced)return;
    let frame=0,last=-1;
    const start=performance.now();
    const tick=(now:number)=>{
      const elapsed=now-start,step=Math.floor(elapsed/70);
      if(step!==last){choice.api.draw(canvas,choice.scene,elapsed);last=step;}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[choice]);
  const extra=choice&&choice.scene!=="original";
  return <div className="offline-screen" data-offline-scene={choice?.scene??"original"} role="alertdialog" aria-label="You're offline" style={{position:"fixed",inset:0,zIndex:100}}>
    <div className="offline-card">
      {extra?<canvas ref={canvasRef} width={160} height={120} role="img" aria-label={choice!.api.captions[choice!.scene]}
        style={{display:"block",margin:"0 auto",width:"min(340px,90vw)",height:"auto",imageRendering:"pixelated",borderRadius:16}}/>:original}
      <h1>You're offline</h1>
      <p className="muted">{extra?choice!.api.captions[choice!.scene]:"Someplace can't reach the internet right now. The mascot tripped over the unplugged cable."}</p>
      <button className="btn primary" type="button" onClick={() => location.reload()}>Retry</button>
    </div>
  </div>;
}
