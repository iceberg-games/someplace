import { sql } from "./db";

export const OWNER_FRAME = "owner";
export const OWNER_FRAME_USERNAME = "spof";
export const ANIMATED_PROFILE_THRESHOLD = 100;
export const ANIMATED_PROFILE_LOCKED = "Animated profiles unlock at 100 followers";

export function isOwnerFrameAccount(username: string | null | undefined): boolean {
  return (username ?? "").toLowerCase() === OWNER_FRAME_USERNAME;
}

/** The exclusive frame is only shown for spof, even if it was stored elsewhere. */
export function visibleAvatarFrame(frame: string | null | undefined, username: string | null | undefined): string {
  const value = frame || "none";
  if (value === OWNER_FRAME && !isOwnerFrameAccount(username)) return "none";
  return value;
}

export type AnimatedPerk = {
  unlocked: boolean;
  followers: number;
  required: number;
  reason: "owner" | "tester" | "followers" | "locked";
};

export async function animatedProfilePerk(userId: string): Promise<AnimatedPerk> {
  const rows = await sql<{ username: string; is_owner: boolean; is_tester: boolean; followers: string }>(
    `select u.username, u.is_owner, coalesce(u.is_tester, false) as is_tester,
            (
              select count(*)::text from (
                select follower_id as uid from follows where followee_id = u.id
                union
                select subscriber_id as uid from subscriptions where channel_id = u.id
              ) fans
            ) as followers
     from users u where u.id = $1`,
    [userId],
  );
  const row = rows[0];
  const followers = Number(row?.followers ?? 0);
  if (row && row.is_owner) {
    return { unlocked: true, followers, required: ANIMATED_PROFILE_THRESHOLD, reason: "owner" };
  }
  if (row?.is_tester) {
    return { unlocked: true, followers, required: ANIMATED_PROFILE_THRESHOLD, reason: "tester" };
  }
  if (followers >= ANIMATED_PROFILE_THRESHOLD) {
    return { unlocked: true, followers, required: ANIMATED_PROFILE_THRESHOLD, reason: "followers" };
  }
  return { unlocked: false, followers, required: ANIMATED_PROFILE_THRESHOLD, reason: "locked" };
}

/** True when a GIF (or animated WebP) contains more than one frame. */
export function isAnimatedImage(bytes: Buffer, mime: string): boolean {
  if (mime === "image/gif" || bytes.subarray(0, 3).toString() === "GIF") return gifFrameCount(bytes) > 1;
  // Animated PNG files contain an acTL chunk before the image data.
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    let i = 8;
    while (i + 12 <= bytes.length) {
      const len = bytes.readUInt32BE(i);
      const type = bytes.subarray(i + 4, i + 8).toString();
      if (type === "acTL" && i + 12 <= bytes.length) return bytes.readUInt32BE(i + 8) > 1;
      if (type === "IDAT" || type === "IEND") break;
      i += 12 + len;
    }
    return false;
  }
  if (mime === "image/webp" || (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP")) {
    return bytes.subarray(12, 16).toString() === "VP8X" && (bytes[20] & 0x02) !== 0;
  }
  return false;
}

function gifFrameCount(bytes: Buffer): number {
  if (bytes.length < 13) return 0;
  let i = 13;
  const packed = bytes[10];
  if (packed & 0x80) i += 3 * (1 << ((packed & 7) + 1));
  let frames = 0;
  const skipSubBlocks = () => {
    while (i < bytes.length) {
      const size = bytes[i];
      i += 1;
      if (!size) break;
      i += size;
    }
  };
  while (i < bytes.length) {
    const b = bytes[i];
    if (b === 0x3b) break;
    if (b === 0x21) {
      i += 2;
      skipSubBlocks();
      continue;
    }
    if (b === 0x2c) {
      frames += 1;
      if (frames > 1) return frames;
      const packed2 = bytes[i + 9] ?? 0;
      i += 10;
      if (packed2 & 0x80) i += 3 * (1 << ((packed2 & 7) + 1));
      i += 1;
      skipSubBlocks();
      continue;
    }
    i += 1;
  }
  return frames;
}
