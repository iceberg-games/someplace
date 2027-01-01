import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { isUuid } from "@/lib/personalization";

export const dynamic="force-dynamic";
export async function GET(request:Request){
 const ids=[...new Set((new URL(request.url).searchParams.get("media")||"").split(",").filter(isUuid))].slice(0,100);
 if(!ids.length)return json({sensitive:[]});
 const rows=await sql<{media_id:string}>("select media_id from game_violence_media where media_id=any($1::uuid[])",[ids]);
 return json({sensitive:rows.map(r=>r.media_id)});
}
