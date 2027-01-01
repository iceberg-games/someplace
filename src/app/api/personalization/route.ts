import { currentUser } from "@/lib/auth";
import { activeNewYearEvent, findNewYearItem } from "@/lib/new-year";
import { ensureNewYearGrants } from "@/lib/new-year-server";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json, rateLimit } from "@/lib/http";
import { textViolation } from "@/lib/moderation";
import { profileLockResponse } from "@/lib/profile-lock";
import {
  DEFAULT_PERSONALIZATION, ICON_COOKIE, POST_BACKGROUNDS, isUuid,
  publicPersonalization, sanitizePersonalization,
} from "@/lib/personalization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const username = url.searchParams.get("username")?.toLowerCase();
  if (username) {
    const rows = await sql<{ id:string; username:string; settings:unknown }>(
      `select u.id,u.username,coalesce(p.settings,'{}'::jsonb) as settings
       from users u left join user_personalization p on p.user_id=u.id
       where lower(u.username)=$1 and u.is_banned=false`, [username]);
    if (!rows[0]) return bad("Profile not found.",404);
    const viewer = await currentUser();
    if (viewer && viewer.id !== rows[0].id) {
      const blocks=await sql("select 1 from blocks where blocker_id=$1 and blocked_id=$2",[viewer.id,rows[0].id]);
      if(blocks.length)return bad("Profile not found.",404);
    }
    return json({ username:rows[0].username, settings:publicPersonalization(sanitizePersonalization(rows[0].settings)) });
  }
  const idsRaw=url.searchParams.get("posts");
  if(idsRaw!==null){
    const ids=[...new Set(idsRaw.split(",").filter(isUuid))].slice(0,100);
    if(!ids.length)return json({posts:{}});
    const viewer=await currentUser();
    const rows=await sql<{id:string; background:string|null; mine:boolean}>(
      `select p.id,coalesce(s.background,up.settings->>'cardBackground','default') as background,
        (p.author_id=$2::uuid) as mine
       from posts p join users u on u.id=p.author_id
       left join post_styles s on s.post_id=p.id
       left join user_personalization up on up.user_id=p.author_id
       where p.id=any($1::uuid[]) and (p.status='published' or p.author_id=$2::uuid or $3::boolean)
       and not exists(select 1 from blocks b where b.blocker_id=$2::uuid and b.blocked_id=p.author_id)`,
      [ids,viewer?.id??null,Boolean(viewer?.isAdmin)]);
    return json({posts:Object.fromEntries(rows.map(r=>[r.id,{background:r.background,specific:true}]))});
  }
  const user=await currentUser();
  if(!user)return json({signedIn:false,settings:DEFAULT_PERSONALIZATION});
  const rows=await sql<{settings:unknown;profile_locked:boolean}>(
    `select coalesce(p.settings,'{}'::jsonb) as settings,coalesce(u.profile_locked,false) as profile_locked
     from users u left join user_personalization p on p.user_id=u.id where u.id=$1`,[user.id]);
  const settings=sanitizePersonalization(rows[0]?.settings);
  const res=json({signedIn:true,username:user.username,locked:Boolean(rows[0]?.profile_locked),settings});
  res.cookies.set(ICON_COOKIE,settings.icon,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:365*86400});
  return res;
}

export async function POST(request:Request){
  const blocked=assertSameOrigin(request);
  if(blocked)return blocked;
  const user=await currentUser();
  if(!user)return bad("Sign in to save your settings.",401);
  if(!rateLimit("personal:"+user.id,120,60000))return bad("Please wait a moment and try again.",429);
  const body=await request.json().catch(()=>null) as {settings?:Record<string,unknown>;reset?:boolean;postId?:string;background?:string}|null;
  if(!body)return bad("Invalid settings.");
  if(body.postId!==undefined){
    if(!isUuid(body.postId)||!POST_BACKGROUNDS.some(b=>b.id===body.background))return bad("Pick a valid post background.");
    const locked=await profileLockResponse(user.id);
    if(locked)return locked;
    const rows=await sql<{author_id:string}>("select author_id from posts where id=$1 and status<>'removed'",[body.postId]);
    if(!rows[0]||rows[0].author_id!==user.id)return bad("You can only change your own post.",403);
    await sql("insert into post_styles(post_id,background) values($1,$2) on conflict(post_id) do update set background=excluded.background",[body.postId,body.background]);
    return json({ok:true});
  }
  const rows=await sql<{settings:unknown}>("select settings from user_personalization where user_id=$1",[user.id]);
  const before=sanitizePersonalization(rows[0]?.settings);
  const patch=body.settings&&typeof body.settings==="object"&&!Array.isArray(body.settings)?body.settings:{};
  const after=body.reset?{...DEFAULT_PERSONALIZATION,icon:before.icon}:sanitizePersonalization({...before,...patch});
  const seasonal = activeNewYearEvent();
  if (seasonal) {
    if (typeof patch.icon === "string" && !seasonal.items.some(i => i.slot === "icon" && i.id === patch.icon)) {
      return bad("Someplace is using New Year app icons until Jan 8. Your saved icon will return automatically.", 403);
    }
    if (patch.applySceneEverywhere !== undefined && after.applySceneEverywhere !== before.applySceneEverywhere) {
      return bad("Someplace is using the New Year site theme until Jan 8.", 403);
    }
  }
  const limitedIcon = findNewYearItem(after.icon);
  if (limitedIcon && limitedIcon.slot === "icon") {
    await ensureNewYearGrants();
    const owned = await sql("select 1 from new_year_inventory where user_id=$1 and item_id=$2", [user.id, limitedIcon.id]);
    if (!owned.length) return bad("Claim this New Year app icon before using it.", 403);
  }
  const personalOnly=new Set(["icon","sound","quality","autoplayProfileSongs","showGameViolence","hideGameViolence"]);
  const changed=(Object.keys(after) as (keyof typeof after)[]).filter(k=>after[k]!==before[k]);
  if(changed.some(k=>!personalOnly.has(k))){
    const locked=await profileLockResponse(user.id);
    if(locked)return locked;
  }
  if(textViolation(after.tabTitle+" "+after.tabEmoji))return bad("That tab title isn't allowed.");
  await sql(
    `insert into user_personalization(user_id,settings) values($1,$2::jsonb)
     on conflict(user_id) do update set settings=excluded.settings,updated_at=now()`,
    [user.id,JSON.stringify(after)]);
  const res=json({ok:true,settings:after});
  res.cookies.set(ICON_COOKIE,after.icon,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:365*86400});
  return res;
}
