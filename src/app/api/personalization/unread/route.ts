import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";
export const dynamic="force-dynamic";
export async function GET(){
 const user=await currentUser();
 if(!user)return json({latest:null});
 const rows=await sql<{latest:Date|null}>(
 "select greatest((select max(created_at) from notifications where user_id=$1),(select max(created_at) from direct_messages where receiver_id=$1 and removed_at is null)) as latest",[user.id]);
 return json({latest:rows[0]?.latest??null});
}
