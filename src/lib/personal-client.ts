import { api } from "./client";
import { displayNewYearIcon } from "@/components/NewYearSiteTheme";
import { ICON_COOKIE, type Personalization } from "./personalization";

export type MyPersonalization = {
  signedIn: boolean;
  username?: string;
  locked?: boolean;
  settings: Personalization;
};
let cache: { at: number; promise: Promise<MyPersonalization> } | null = null;

export function getMyPersonalization(force=false):Promise<MyPersonalization>{
  if(!cache||force||Date.now()-cache.at>30000){
    const promise=api("/api/personalization") as Promise<MyPersonalization>;
    cache={at:Date.now(),promise};
    promise.catch(()=>{if(cache?.promise===promise)cache=null;});
  }
  return cache.promise;
}

export function broadcastPersonalization(data:MyPersonalization){
  cache={at:Date.now(),promise:Promise.resolve(data)};
  window.dispatchEvent(new CustomEvent("someplace-personalization",{detail:data}));
}

export function applyIconLinks(savedIcon:string){
  const icon=displayNewYearIcon(savedIcon);
  const values:[string,string][]=[
    ["apple-touch-icon","/api/app-icon?size=180&v="+encodeURIComponent(icon)],
    ["manifest","/api/app-manifest?v="+encodeURIComponent(icon)],
  ];
  for(const [rel,href] of values){
    const links=document.querySelectorAll<HTMLLinkElement>('link[rel="'+rel+'"]');
    if(links.length){links.forEach(l=>{if(l.getAttribute("href")!==href)l.setAttribute("href",href);});}
  }
  document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach(l=>{
    const size=l.getAttribute("sizes")==="32x32"?32:192;
    const href="/api/app-icon?size="+size+"&v="+encodeURIComponent(icon);
    if(l.getAttribute("href")!==href)l.setAttribute("href",href);
  });
  document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]').forEach(l=>{
    if(l.crossOrigin!=="use-credentials")l.crossOrigin="use-credentials";
  });
}
void ICON_COOKIE;

export function playNotificationSound(sound:string){
  if(!sound||sound==="off")return;
  const audio=new Audio("/sounds/"+sound+".wav");
  audio.volume=.65;
  void audio.play().catch(()=>{});
}

export function previewQuality():string{
  try{return localStorage.getItem("someplace_video_quality")||"original";}catch{return "original";}
}
