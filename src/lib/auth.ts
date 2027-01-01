import { ICON_COOKIE, isAppIcon } from "./personalization";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { sql } from "./db";
import { isOwnerGoogleEmail } from "./google";
import { getClientIp, getUserAgent } from "./ipban";

const scrypt = promisify(scryptCb);
const COOKIE = "someplace_session";
const SESSION_DAYS = 365;

export type SessionUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  isSample: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  googleEmail: string | null;
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 32)) as Buffer;
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const next = (await scrypt(password, salt, 32)) as Buffer;
  const prev = Buffer.from(hash, "hex");
  if (prev.length !== next.length) return false;
  return timingSafeEqual(prev, next);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, request?: Request): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  const ip = request ? getClientIp(request) : null;
  const ua = request ? getUserAgent(request) : null;
  await sql(
    `insert into sessions (id, user_id, token_hash, expires_at, ip_address, user_agent, last_seen_at)
     values ($1, $2, $3, $4, $5, $6, now())`,
    [crypto.randomUUID(), userId, hashToken(token), expires.toISOString(), ip, ua],
  );
  const jar = await cookies();
  if (jar.get("someplace_ban_notice")) {
    jar.set("someplace_ban_notice", "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(0) });
  }
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
  let icon = "classic";
  try {
    const settings = await sql<{ settings: { icon?: string } }>("select settings from user_personalization where user_id=$1", [userId]);
    const chosen = settings[0]?.settings?.icon;
    if (isAppIcon(chosen)) icon = chosen;
  } catch {
    // Signing in still works if the personalization settings cannot be read.
  }
  jar.set(ICON_COOKIE, icon, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 365 * 86400,
  });
  return token;
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
  jar.set(ICON_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", expires: new Date(0) });
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", expires: new Date(0) });
}

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await sql<{
    id: string;
    username: string;
    display_name: string;
    bio: string;
    is_sample: boolean;
    is_admin: boolean;
    is_owner: boolean;
    is_banned: boolean;
    google_email: string | null;
  }>(
    `select u.id, u.username, u.display_name, u.bio, u.is_sample, u.is_admin, u.is_owner, u.is_banned, u.google_email
     from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row || row.is_banned) return null;
  // Presence: remember activity (throttled to once a minute per session).
  void sql(
    "update sessions set last_seen_at = now() where token_hash = $1 and last_seen_at < now() - interval '60 seconds'",
    [hashToken(token)],
  ).catch(() => undefined);
  void sql(
    "update users set last_seen_at = now() where id = $1 and (last_seen_at is null or last_seen_at < now() - interval '60 seconds')",
    [row.id],
  ).catch(() => undefined);
  const ownerByEmail = isOwnerGoogleEmail(row.google_email);
  const isOwner = row.is_owner || ownerByEmail;
  const isAdmin = row.is_admin || isOwner;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    isSample: row.is_sample,
    isAdmin,
    isOwner,
    googleEmail: row.google_email,
  };
}

export function validUsername(username: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(username);
}

export function validPassword(password: string): boolean {
  return password.length >= 8 && password.length <= 72;
}
