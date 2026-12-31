import { sql } from "./db";
import { bad } from "./http";

export const PROFILE_LOCKED_MESSAGE = "Profile editing is locked by a moderator";

export async function isProfileLocked(userId: string): Promise<boolean> {
  const rows = await sql<{ profile_locked: boolean }>("select profile_locked from users where id = $1", [userId]);
  return Boolean(rows[0]?.profile_locked);
}

export async function profileLockResponse(userId: string) {
  return (await isProfileLocked(userId)) ? bad(PROFILE_LOCKED_MESSAGE, 403) : null;
}
