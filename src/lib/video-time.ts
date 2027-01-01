export type Chapter = { time: number; title: string };
export function formatTime(value: number): string {
 const n=Math.max(0,Math.floor(Number.isFinite(value)?value:0));
 const h=Math.floor(n/3600),m=Math.floor((n%3600)/60),s=n%60;
 return (h?h+":"+String(m).padStart(2,"0"):String(m))+":"+String(s).padStart(2,"0");
}
export function parseTime(value:string):number|null {
 const m=/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/.exec(value.trim());
 if(!m)return null;
 const a=m[1]===undefined?0:Number(m[1]),b=Number(m[2]),c=Number(m[3]);
 if(c>=60||(m[1]!==undefined&&b>=60))return null;
 return a*3600+b*60+c;
}
export function parseChapters(text:string):Chapter[] {
 const found:Chapter[]=[];
 for(const line of text.split(/\r?\n/)){
   const m=/^\s*(?:[-*•]\s*)?[\[(]?(\d{1,3}:\d{2}(?::\d{2})?)[\])]?\s*(?:[-–—:|]\s*)?(.+)$/.exec(line);
   if(m){
     const time=parseTime(m[1]);
     if(time!==null)found.push({time,title:m[2].trim().slice(0,80)});
   }
 }
 found.sort((a,b)=>a.time-b.time);
 return found.filter((c,i)=>i===0||c.time!==found[i-1].time).slice(0,100);
}
export function commentTimes(text:string):number[] {
 const result:number[]=[];
 const re=/(?:^|[^\d:])(\d{1,3}:\d{2}(?::\d{2})?)(?![\d:])/g;
 for(const m of text.matchAll(re)){
   const t=parseTime(m[1]);
   if(t!==null&&!result.includes(t))result.push(t);
 }
 return result;
}
export function toWebVTT(input:string):string {
 const text=input.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
 if(!text)throw new Error("The captions file is empty.");
 let out=text;
 if(!/^WEBVTT(?:\s|$)/.test(text)){
   out="WEBVTT\n\n"+text.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g,"$1.$2");
 }
 const lines=out.split("\n");
 let cues=0;
 for(let i=0;i<lines.length;i++){
   if(!lines[i].includes("-->"))continue;
   const m=/^\s*(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})\s*-->\s*(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})(?:\s+.*)?$/.exec(lines[i]);
   if(!m)throw new Error("That captions file has an invalid timestamp. Use a .vtt or .srt file.");
   const start=Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000;
   const end=Number(m[5]||0)*3600+Number(m[6])*60+Number(m[7])+Number(m[8])/1000;
   if(Number(m[2])>59||Number(m[3])>59||Number(m[6])>59||Number(m[7])>59||end<=start)throw new Error("That captions file has an invalid timestamp.");
   cues++;
 }
 if(!cues)throw new Error("No captions were found. Upload a .vtt or .srt file.");
 // Keep caption text plain so uploaded markup cannot add external links.
 out=out.replace(/<[^>]*>/g,"");
 return out+"\n";
}
