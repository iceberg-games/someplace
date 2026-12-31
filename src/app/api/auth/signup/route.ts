import { createSession, hashPassword, validPassword, validUsername } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { ensureProfile } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "signup"), 8, 60_000)) return bad("Please wait a moment and try again.", 429);
  const body = (await request.json().catch(() => null)) as { username?: string; password?: string; displayName?: string } | null;
  const username = body?.username?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const displayName = (body?.displayName?.trim() || username).slice(0, 40);
  if (!validUsername(username)) return bad("Usernames use 3 to 20 letters, numbers, or underscores.");
  if (!validPassword(password)) return bad("Passwords need at least 8 characters.");
  const taken = await sql("select 1 from users where username = $1", [username]);
  if (taken.length) return bad("That username is taken.");
  const id = crypto.randomUUID();
  await sql(
    "insert into users (id, username, display_name, password_hash) values ($1,$2,$3,$4)",
    [id, username, displayName, await hashPassword(password)],
  );
  await ensureProfile(id);
  await createSession(id);
  return json({ ok: true, username });
}
