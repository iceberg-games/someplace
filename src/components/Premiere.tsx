"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { api } from "@/lib/client";

type Info={status:string;title:string;username:string;scheduledFor:string|null;now:string};

export function Premiere({postId,onReady,owner=false,compact=false}:{postId:string;onReady?:()=>void;owner?:boolean;compact?:boolean}){
 const [info,setInfo]=useState<Info|null>(null);
 const [remaining,setRemaining]=useState(0);
 const [note,setNote]=useState("");
 const ready=useRef(onReady);ready.current=onReady;
 useEffect(()=>{
   let live=true,offset=0,target=0,finished=false,checking=false;
   const load=async()=>{
     if(checking)return;checking=true;
     try{
       const d=await api("/api/video/"+postId+"?premiere=1") as Info;
       if(!live)return;
       offset=new Date(d.now).getTime()-Date.now();
       target=d.scheduledFor?new Date(d.scheduledFor).getTime():0;
       setInfo(d);
       setRemaining(Math.max(0,Math.ceil((target-Date.now()-offset)/1000)));
       if(d.status==="published"){
         if(!finished){finished=true;ready.current?.();}
       }
     }catch{}finally{checking=false;}
   };
   void load();
   const timer=setInterval(()=>{
     if(!target||finished)return;
     const left=Math.max(0,Math.ceil((target-Date.now()-offset)/1000));
     setRemaining(left);
     if(left===0)void load();
   },1000);
   return()=>{live=false;clearInterval(timer);};
 },[postId]);
 if(!info||info.status!=="scheduled")return null;
 const days=Math.floor(remaining/86400),hours=Math.floor(remaining%86400/3600),mins=Math.floor(remaining%3600/60),secs=remaining%60;
 const countdown=(days?days+"d ":"")+[hours,mins,secs].map(n=>String(n).padStart(2,"0")).join(":");
 if(compact)return <Link href={"/post/"+postId} className="badge">🎬 Premiere in {countdown}</Link>;
 return <div className="card stack premiere">
   <span>🎬 Premiere</span>
   {!owner?<h2>{info.title||"Upcoming video"}</h2>:null}
   {!owner?<Link href={"/u/"+info.username}>@{info.username}</Link>:null}
   <strong className="premiere-countdown">{remaining?countdown:"Starting soon…"}</strong>
   <p style={{margin:0}}>{info.scheduledFor?new Date(info.scheduledFor).toLocaleString():""}</p>
   <button type="button" className="btn sm" onClick={async()=>{
     const url=window.location.origin+"/post/"+postId;
     try{await navigator.clipboard.writeText(url);setNote("Premiere link copied!");}catch{setNote(url);}
   }}>Copy premiere link</button>
   {note?<p role="status" style={{margin:0,overflowWrap:"anywhere"}}>{note}</p>:null}
 </div>;
}

