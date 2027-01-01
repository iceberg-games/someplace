import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cache=new Map<string,{bytes:Buffer;mime:string}>();
const pending=new Map<string,Promise<{bytes:Buffer;mime:string}>>();
let queue:Promise<unknown>=Promise.resolve();
let cachedBytes=0;
const MAX=80*1024*1024;

export function reducedVideo(id:string,original:Buffer,mime:string,quality:"low"|"very-low"){
 const key=id+":"+quality;
 const hit=cache.get(key);
 if(hit){cache.delete(key);cache.set(key,hit);return Promise.resolve(hit);}
 const active=pending.get(key);
 if(active)return active;
 if(pending.size>=6)return Promise.reject(new Error("Video conversion is busy."));
 const job=queue.catch(()=>{}).then(async()=>{
   const dir=await mkdtemp(join(tmpdir(),"someplace-quality-"));
   try{
     const input=join(dir,"input"),output=join(dir,"output.mp4");
     await writeFile(input,original);
     const height=quality==="very-low"?240:360;
     await new Promise<void>((resolve,reject)=>{
       const child=spawn("ffmpeg",[
         "-nostdin","-v","error","-y","-protocol_whitelist","file,pipe","-i",input,
         "-map","0:v:0","-map","0:a:0?",
         "-vf","scale=-2:'min("+height+",ih)'",
         "-c:v","libx264","-preset","veryfast","-crf",quality==="very-low"?"34":"31",
         "-maxrate",quality==="very-low"?"350k":"700k","-bufsize","1400k",
         "-pix_fmt","yuv420p","-threads","2",
         "-c:a","aac","-b:a","64k","-movflags","+faststart",output
       ],{stdio:"ignore"});
       const timer=setTimeout(()=>{child.kill("SIGKILL");reject(new Error("Video conversion timed out."));},90000);
       child.on("error",e=>{clearTimeout(timer);reject(e);});
       child.on("close",code=>{clearTimeout(timer);if(code===0)resolve();else reject(new Error("Video conversion failed."));});
     });
     const converted=await readFile(output);
     const result=converted.length<original.length?{bytes:converted,mime:"video/mp4"}:{bytes:original,mime};
     if(result.bytes.length<=MAX){
       while(cachedBytes+result.bytes.length>MAX&&cache.size){
         const first=cache.keys().next().value as string;
         cachedBytes-=cache.get(first)!.bytes.length;cache.delete(first);
       }
       cache.set(key,result);cachedBytes+=result.bytes.length;
     }
     return result;
   }finally{await rm(dir,{recursive:true,force:true});}
 });
 queue=job;
 pending.set(key,job);
 void job.finally(()=>pending.delete(key)).catch(()=>{});
 return job;
}
