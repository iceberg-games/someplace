import { createSession, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "login"), 12, 60_000)) return bad("Please wait a moment and try again.", 429);
  const body = (await request.json().catch(() => null)) as { username?: string; password?: string } | null;
  const username = body?.username?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const rows = await sql<{ id: string; password_hash: string }>("select id, password_hash from users where username = $1", [username]);
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) return bad("Those details did not match.", 401);
  await createSession(user.id);
  return json({ ok: true });
}
