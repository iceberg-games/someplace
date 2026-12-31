import { createSession, hashPassword, validPassword, validUsername } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { getClientIp, isIpBanned } from "@/lib/ipban";
import { ensureProfile, nextMemberNumber } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "signup"), 8, 60_000)) return bad("Please wait a moment and try again.", 429);
  const ip = getClientIp(request);
  if (await isIpBanned(ip)) {
    return bad("This connection is not allowed to sign in or create accounts.", 403);
  }
  const body = (await request.json().catch(() => null)) as {
    username?: string;
    password?: string;
    displayName?: string;
    invite?: string;
  } | null;
  const username = body?.username?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const displayName = (body?.displayName?.trim() || username).slice(0, 40);
  if (!validUsername(username)) return bad("Usernames use 3 to 20 letters, numbers, or underscores.");
  if (!validPassword(password)) return bad("Passwords need at least 8 characters.");
  const taken = await sql("select 1 from users where username = $1", [username]);
  if (taken.length) return bad("That username is taken.");

  let invitedById: string | null = null;
  const inviteCode = body?.invite?.trim().toLowerCase() ?? "";
  if (inviteCode) {
    const inv = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [inviteCode]);
    if (inv[0]) invitedById = inv[0].id;
  }

  const id = crypto.randomUUID();
  const memberNumber = await nextMemberNumber();
  await sql(
    `insert into users (id, username, display_name, password_hash, invited_by, member_number)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, username, displayName, await hashPassword(password), invitedById, memberNumber],
  );
  await ensureProfile(id);
  await createSession(id, request);
  return json({ ok: true, username });
}
