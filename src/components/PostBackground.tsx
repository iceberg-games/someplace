"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { POST_BACKGROUNDS } from "@/lib/personalization";

export function PostBackground({postId}:{postId:string}){
 const [value,setValue]=useState("");
 const [error,setError]=useState("");
 return <div className="post-background-control">
  <details onToggle={e=>{
    const el=e.currentTarget.closest<HTMLElement>("[data-personal-post]");
    if(el)setValue(el.dataset.postBg||"default");
  }}>
   <summary>🎨 Background</summary>
   <label className="personal-field">Post background
    <select value={value} onChange={async e=>{
      const background=e.target.value;setError("");
      try{
        await api("/api/personalization",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({postId,background})});
        setValue(background);
        window.dispatchEvent(new CustomEvent("someplace-post-style",{detail:{id:postId,background}}));
      }catch(err){setError(err instanceof Error?err.message:"Could not change the background.");}
    }}>
     {!value?<option value="">Choose a background</option>:null}
     {POST_BACKGROUNDS.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
   </label>
   {error?<p className="danger" role="alert">{error}</p>:null}
  </details>
 </div>;
}
