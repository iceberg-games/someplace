import { createBanNotice } from "@/lib/ban-notice";
import { createSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isOwnerGoogleEmail, verifyGoogleIdToken } from "@/lib/google";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { getClientIp, isIpBanned } from "@/lib/ipban";
import { ensureProfile, nextMemberNumber } from "@/lib/store";

function slugUsername(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 14);
  return base.length >= 3 ? base : "member";
}

async function generateUniqueUsername(seed: string): Promise<string> {
  const base = slugUsername(seed);
  const exact = await sql("select 1 from users where username = $1", [base]);
  if (!exact.length) return base;
  for (let i = 0; i < 12; i++) {
    const suffix = Math.floor(100 + Math.random() * 9000);
    const candidate = `${base.slice(0, 15)}_${suffix}`.slice(0, 20);
    const taken = await sql("select 1 from users where username = $1", [candidate]);
    if (!taken.length) return candidate;
  }
  return `u_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "google-auth"), 20, 60_000)) {
    return bad("Please wait a moment and try again.", 429);
  }
  const ip = getClientIp(request);
  if (await isIpBanned(ip)) {
    return bad("This connection is not allowed to sign in or create accounts.", 403);
  }

  const body = (await request.json().catch(() => null)) as { credential?: string; invite?: string } | null;
  const credential = body?.credential?.trim() ?? "";
  if (!credential) return bad("Missing Google credential.");

  let payload;
  try {
    payload = await verifyGoogleIdToken(credential);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Google sign-in failed.", 401);
  }

  const email = payload.email.toLowerCase();
  const owner = isOwnerGoogleEmail(email);

  const existing = await sql<{
    id: string;
    username: string;
    is_banned: boolean;
    is_admin: boolean;
    is_owner: boolean;
  }>(
    "select id, username, is_banned, is_admin, is_owner from users where google_sub = $1",
    [payload.sub],
  );

  if (existing[0]) {
    const user = existing[0];
    if (user.is_banned) {
      await createBanNotice(user.id);
      return bad("This account has been banned.", 403);
    }
    if (owner && (!user.is_admin || !user.is_owner)) {
      await sql("update users set is_admin = true, is_owner = true, google_email = $2 where id = $1", [user.id, email]);
    } else {
      await sql("update users set google_email = $2 where id = $1", [user.id, email]);
    }
    await ensureProfile(user.id);
    await createSession(user.id, request);
    return json({ ok: true, username: user.username, created: false, isAdmin: user.is_admin || owner });
  }

  let invitedById: string | null = null;
  const inviteCode = body?.invite?.trim().toLowerCase() ?? "";
  if (inviteCode) {
    const inv = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [inviteCode]);
    if (inv[0]) invitedById = inv[0].id;
  }

  const seed = payload.name || email.split("@")[0] || "member";
  const username = await generateUniqueUsername(seed);
  const displayName = (payload.name?.trim() || username).slice(0, 40);
  const id = crypto.randomUUID();
  const memberNumber = await nextMemberNumber();

  await sql(
    `insert into users (id, username, display_name, password_hash, google_sub, google_email, is_admin, is_owner, invited_by, member_number)
     values ($1, $2, $3, '', $4, $5, $6, $7, $8, $9)`,
    [id, username, displayName, payload.sub, email, owner, owner, invitedById, memberNumber],
  );
  await ensureProfile(id);
  await createSession(id, request);
  return json({ ok: true, username, created: true, isAdmin: owner });
}
