import { createBanNotice } from "@/lib/ban-notice";
import { createSession, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { getClientIp, isIpBanned } from "@/lib/ipban";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "login"), 12, 60_000)) return bad("Please wait a moment and try again.", 429);
  const ip = getClientIp(request);
  if (await isIpBanned(ip)) {
    return bad("This connection is not allowed to sign in or create accounts.", 403);
  }
  const body = (await request.json().catch(() => null)) as { username?: string; password?: string } | null;
  const username = body?.username?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const rows = await sql<{ id: string; password_hash: string; is_banned: boolean }>(
    "select id, password_hash, is_banned from users where username = $1",
    [username],
  );
  const user = rows[0];
  if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash))) {
    return bad("Those details did not match.", 401);
  }
  if (user.is_banned) {
    await createBanNotice(user.id);
    return bad("This account has been banned.", 403);
  }
  await createSession(user.id, request);
  return json({ ok: true });
}
