import { sql } from "./db";

export function isIpBanEnabled(): boolean {
  return process.env.IP_BAN_ENABLED?.trim().toLowerCase() === "true";
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

export function getUserAgent(request: Request): string {
  return (request.headers.get("user-agent") ?? "").slice(0, 240);
}

export async function isIpBanned(ip: string): Promise<boolean> {
  if (!isIpBanEnabled()) return false;
  if (!ip) return false;
  const rows = await sql("select 1 from banned_ips where ip_address = $1 limit 1", [ip]);
  return rows.length > 0;
}

export async function banUserWithIps(
  targetUserId: string,
  adminId: string,
  reason: string,
): Promise<{ recordedIps: number }> {
  const cleanReason = reason.trim().slice(0, 240) || "Banned by admin";
  await sql(
    "update users set is_banned = true, banned_at = now(), ban_reason = $2 where id = $1",
    [targetUserId, cleanReason],
  );
  const recentSessions = await sql<{ ip_address: string | null; user_agent: string | null }>(
    `select distinct ip_address, user_agent
     from sessions
     where user_id = $1 and ip_address is not null and ip_address <> ''
     limit 20`,
    [targetUserId],
  );
  let recordedIps = 0;
  for (const row of recentSessions) {
    if (!row.ip_address) continue;
    const exists = await sql(
      "select 1 from banned_ips where ip_address = $1 and user_id = $2 limit 1",
      [row.ip_address, targetUserId],
    );
    if (!exists.length) {
      await sql(
        `insert into banned_ips (id, ip_address, user_id, user_agent, reason, banned_by)
         values ($1, $2, $3, $4, $5, $6)`,
        [crypto.randomUUID(), row.ip_address, targetUserId, row.user_agent ?? "", cleanReason, adminId],
      );
      recordedIps += 1;
    }
  }
  // Retain only notice tokens; the actual login sessions are still removed.
  await sql(
    `with saved as (
       insert into ban_notices (token_hash, user_id, expires_at)
       select token_hash, user_id, expires_at from sessions
       where user_id = $1 and expires_at > now()
       on conflict (token_hash) do nothing
     )
     delete from sessions where user_id = $1`,
    [targetUserId],
  );
  return { recordedIps };
}

export async function unbanUser(targetUserId: string): Promise<void> {
  await sql(
    "update users set is_banned = false, banned_at = null, ban_reason = null where id = $1",
    [targetUserId],
  );
  await sql("delete from banned_ips where user_id = $1", [targetUserId]);
  await sql("delete from ban_notices where user_id = $1", [targetUserId]);
}
