import { publishDueScheduledPosts } from "@/lib/store";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json, rateLimit } from "@/lib/http";
import { isUuid } from "@/lib/personalization";
import { textViolation } from "@/lib/moderation";
import { toWebVTT } from "@/lib/video-time";

export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};

async function access(id:string, allowPreview=false){
 if(!isUuid(id))return null;
 const user=await currentUser();
 const rows=await sql<{id:string;author_id:string;status:string;scheduled_for:Date|null;title:string;username:string;media_id:string|null}>(
 `select p.id,p.author_id,p.status,p.scheduled_for,p.title,u.username,
   (select m.id from post_media pm join media m on m.id=pm.media_id where pm.post_id=p.id and m.kind='video' order by pm.position limit 1) as media_id
  from posts p join users u on u.id=p.author_id where p.id=$1 and u.is_banned=false`,[id]);
 const p=rows[0];
 if(!p)return null;
 const owner=Boolean(user&&(user.id===p.author_id||user.isAdmin));
 if(user&&!owner){
   const b=await sql("select 1 from blocks where (blocker_id=$1 and blocked_id=$2) or (blocker_id=$2 and blocked_id=$1)",[user.id,p.author_id]);
   if(b.length)return null;
 }
 if(p.status!=="published"&&!owner&&!(allowPreview&&p.status==="scheduled"))return null;
 if(p.status==="removed")return null;
 return {user,p,owner};
}

export async function GET(request:Request,context:Context){
 await publishDueScheduledPosts();
 const {id}=await context.params;
 const url=new URL(request.url);
 const a=await access(id,url.searchParams.get("premiere")==="1");
 if(!a)return bad("Video not found.",404);
 const {p,user,owner}=a;
 if(url.searchParams.get("premiere")==="1"){
   if(p.status!=="scheduled"&&p.status!=="published")return bad("Premiere not found.",404);
   return json({status:p.status,title:p.title,username:p.username,scheduledFor:p.scheduled_for,now:new Date().toISOString()});
 }
 const party=url.searchParams.get("party");
 if(party){
   if(!isUuid(party))return bad("Watch party not found.",404);
   const rows=await sql<{id:string;host_id:string;position:number;playing:boolean;updated_at:Date}>(
     "select id,host_id,position,playing,updated_at from watch_parties where id=$1 and post_id=$2",[party,id]);
   if(!rows[0])return bad("Watch party not found.",404);
   const r=rows[0];
   const messages=await sql(
    `select * from (
       select m.id,m.body,m.created_at as "createdAt",u.username
       from watch_party_messages m join users u on u.id=m.user_id
       where m.party_id=$1 and u.is_banned=false
       and not exists(select 1 from blocks b where $2::uuid is not null and ((b.blocker_id=$2::uuid and b.blocked_id=m.user_id) or (b.blocked_id=$2::uuid and b.blocker_id=m.user_id)))
       order by m.created_at desc limit 60
     ) recent order by "createdAt" asc`,[party,user?.id??null]);
   const position=Number(r.position)+(r.playing?Math.max(0,(Date.now()-new Date(r.updated_at).getTime())/1000):0);
   return json({id:r.id,host:user?.id===r.host_id,position,playing:r.playing,messages});
 }
 const captions=p.media_id?await sql<{vtt:string}>("select vtt from video_captions where media_id=$1",[p.media_id]):[];
 const original=await sql<{id:string;title:string;username:string}>(
   `select o.id,o.title,u.username from video_remixes r join posts o on o.id=r.original_id join users u on u.id=o.author_id
    where r.post_id=$1 and o.status='published' and u.is_banned=false`,[id]);
 const remixes=await sql<{id:string;title:string;username:string}>(
   `select o.id,o.title,u.username from video_remixes r join posts o on o.id=r.post_id join users u on u.id=o.author_id
    where r.original_id=$1 and o.status='published' and u.is_banned=false
    and not exists(select 1 from game_violence_posts gv join user_personalization up on up.user_id=$2::uuid where gv.post_id=o.id and up.settings->>'hideGameViolence'='true')
    order by o.created_at desc limit 20`,[id,user?.id??null]);
 return json({captions:captions[0]?.vtt??"",owner,original:original[0]??null,remixes});
}

export async function POST(request:Request,context:Context){
 const blocked=assertSameOrigin(request);if(blocked)return blocked;
 const {id}=await context.params;
 const a=await access(id);
 if(!a)return bad("Video not found.",404);
 const {p,user,owner}=a;
 if(!user)return bad("Sign in to use this feature.",401);
 if(!p.media_id)return bad("This post has no video.");
 const raw=await request.text();
 if(raw.length>220000)return bad("That file is too large.",413);
 let body:Record<string,unknown>;
 try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw new Error();}
 catch{return bad("Invalid request.");}

 if(body.action==="captions"){
   if(!owner)return bad("Only the video's creator can change its captions.",403);
   if(body.remove===true){
     await sql("delete from video_captions where media_id=$1",[p.media_id]);
     return json({ok:true,captions:""});
   }
   if(typeof body.captions!=="string"||body.captions.length>200000)return bad("Captions must be smaller than 200 KB.");
   let vtt:string;
   try{vtt=toWebVTT(body.captions);}catch(e){return bad(e instanceof Error?e.message:"Invalid captions.");}
   const text=vtt.split("\n").filter(l=>!l.includes("-->")&&!/^\d+$/.test(l.trim())).join("\n");
   if(textViolation(text))return bad("These captions go against our community standards.");
   await sql("insert into video_captions(media_id,vtt) values($1,$2) on conflict(media_id) do update set vtt=excluded.vtt,updated_at=now()",[p.media_id,vtt]);
   return json({ok:true,captions:vtt});
 }
 if(p.status!=="published")return bad("Watch parties are available after the video is published.");
 if(body.action==="create-party"){
   if(!rateLimit("party-create:"+user.id,20,3600000))return bad("Too many watch parties. Try again later.",429);
   const party=crypto.randomUUID();
   const position=typeof body.position==="number"&&Number.isFinite(body.position)?Math.max(0,Math.min(86400,body.position)):0;
   await sql("insert into watch_parties(id,post_id,host_id,position,playing) values($1,$2,$3,$4,$5)",[party,id,user.id,position,body.playing===true]);
   return json({ok:true,id:party});
 }
 const party=body.party;
 if(!isUuid(party))return bad("Watch party not found.",404);
 const rows=await sql<{host_id:string}>("select host_id from watch_parties where id=$1 and post_id=$2",[party,id]);
 if(!rows[0])return bad("Watch party not found.",404);
 if(body.action==="sync"){
   if(rows[0].host_id!==user.id)return bad("Only the host controls the watch party.",403);
   if(typeof body.position!=="number"||!Number.isFinite(body.position))return bad("Invalid video position.");
   await sql("update watch_parties set position=$2,playing=$3,updated_at=now() where id=$1",
     [party,Math.max(0,Math.min(86400,body.position)),body.playing===true]);
   return json({ok:true});
 }
 if(body.action==="chat"){
   if(!rateLimit("party-chat:"+user.id,20,30000))return bad("Slow down a little before sending another message.",429);
   const text=typeof body.message==="string"?body.message.trim().slice(0,280):"";
   if(!text)return bad("Write a message.");
   if(textViolation(text))return bad("That message goes against our community standards.");
   await sql("insert into watch_party_messages(id,party_id,user_id,body) values($1,$2,$3,$4)",[crypto.randomUUID(),party,user.id,text]);
   return json({ok:true});
 }
 return bad("Unknown action.");
}
