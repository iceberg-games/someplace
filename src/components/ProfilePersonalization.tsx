"use client";
import { useEffect,useState } from "react";
import type { PublicPersonalization } from "@/lib/personalization";
import { BackgroundScene } from "./PersonalEffects";

export function ProfilePersonalization({username,hideScene=false}:{username:string;hideScene?:boolean}){
 const [settings,setSettings]=useState<PublicPersonalization|null>(null);
 useEffect(()=>{
  let live=true;
  const load=()=>fetch("/api/personalization?username="+encodeURIComponent(username),{credentials:"same-origin",cache:"no-store"})
   .then(r=>r.ok?r.json():null).then(d=>{if(live&&d)setSettings(d.settings);}).catch(()=>{});
  void load();
  window.addEventListener("someplace-personalization",load);
  return()=>{live=false;window.removeEventListener("someplace-personalization",load);};
 },[username]);
 if(!settings)return null;
 return <>
   {hideScene?null:<BackgroundScene scene={settings.scene}/>}
   {settings.entrance==="dissolve"?<div className="pixel-dissolve" aria-hidden="true">{Array.from({length:64},(_,i)=><i key={i} style={{animationDelay:(((i*37)%64)/64*.65)+"s"}}/>)}</div>:null}
 </>;
}
