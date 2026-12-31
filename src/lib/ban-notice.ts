import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

export const BAN_COOKIE = "someplace_ban_notice";
const DAYS = 365;

export function hashNoticeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type BanNotice = {
  userId: string;
  reason: string;
  avatarId: string | null;
};

export async function readBanNotice(): Promise<BanNotice | null> {
  const jar = await cookies();
  const notice = jar.get(BAN_COOKIE)?.value;
  const session = jar.get("someplace_session")?.value;
  const hashes = [notice, session].filter((t): t is string => Boolean(t)).map(hashNoticeToken);
  if (!hashes.length) return null;
  const order = notice ? [hashNoticeToken(notice)] : session ? [hashNoticeToken(session)] : [];
  if (notice && session) order.push(hashNoticeToken(session));
  for (const hash of order) {
    const rows = await sql<{ id: string; ban_reason: string | null; avatar_media_id: string | null }>(
      `select u.id, u.ban_reason, p.avatar_media_id
       from (
         select user_id from ban_notices where token_hash = $1 and expires_at > now()
         union
         select user_id from sessions where token_hash = $1 and expires_at > now()
       ) tokens
       join users u on u.id = tokens.user_id
       left join profiles p on p.user_id = u.id
       where u.is_banned = true
       limit 1`,
      [hash],
    );
    if (rows[0]) {
      return { userId: rows[0].id, reason: rows[0].ban_reason ?? "", avatarId: rows[0].avatar_media_id };
    }
  }
  return null;
}

// Called only after the banned account's credentials have been verified.
export async function createBanNotice(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + DAYS * 86400000);
  await sql(
    "delete from ban_notices where user_id = $1 and expires_at <= now()",
    [userId],
  );
  // Bound the number of notices created by repeated login attempts.
  await sql(
    `delete from ban_notices where user_id = $1 and token_hash not in
       (select token_hash from ban_notices where user_id = $1 order by expires_at desc limit 19)`,
    [userId],
  );
  await sql(
    "insert into ban_notices (token_hash, user_id, expires_at) values ($1, $2, $3)",
    [hashNoticeToken(token), userId, expires.toISOString()],
  );
  const jar = await cookies();
  jar.set(BAN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function clearBanNoticeCookie(): Promise<void> {
  const jar = await cookies();
  if (jar.get(BAN_COOKIE)) {
    jar.set(BAN_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(0) });
  }
}
