import { sql } from "./db";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

export async function recordVisitStreak(userId: string): Promise<void> {
  try {
    const today = todayIso();
    const yesterday = yesterdayIso();
    const rows = await sql<{ visit_streak: number; best_visit_streak: number; last_visit_date: string }>(
      "select visit_streak, best_visit_streak, last_visit_date from users where id = $1",
      [userId],
    );
    const row = rows[0];
    if (!row || row.last_visit_date === today) return;
    const next = row.last_visit_date === yesterday ? (row.visit_streak || 0) + 1 : 1;
    const best = Math.max(next, row.best_visit_streak || 0);
    await sql(
      "update users set visit_streak = $2, best_visit_streak = $3, last_visit_date = $4 where id = $1",
      [userId, next, best, today],
    );
  } catch {
    // non-fatal
  }
}

export async function recordUploadStreak(userId: string): Promise<void> {
  try {
    const today = todayIso();
    const yesterday = yesterdayIso();
    const rows = await sql<{ upload_streak: number; last_upload_date: string }>(
      "select upload_streak, last_upload_date from users where id = $1",
      [userId],
    );
    const row = rows[0];
    if (!row || row.last_upload_date === today) return;
    const next = row.last_upload_date === yesterday ? (row.upload_streak || 0) + 1 : 1;
    await sql("update users set upload_streak = $2, last_upload_date = $3 where id = $1", [userId, next, today]);
  } catch {
    // non-fatal
  }
}

export async function notifyUser(opts: {
  userId: string;
  actorId?: string | null;
  kind: "upload" | "subscribe" | "like" | "comment" | "reply" | "pin" | "mention";
  postId?: string | null;
  message: string;
}): Promise<void> {
  if (opts.actorId && opts.actorId === opts.userId) return;
  try {
    await sql(
      "insert into notifications (id, user_id, actor_id, kind, post_id, message) values ($1, $2, $3, $4, $5, $6)",
      [crypto.randomUUID(), opts.userId, opts.actorId ?? null, opts.kind, opts.postId ?? null, opts.message.slice(0, 240)],
    );
  } catch {
    // non-fatal
  }
}

export async function notifySubscribersOfUpload(authorId: string, authorName: string, postId: string, title: string): Promise<void> {
  try {
    const subs = await sql<{ subscriber_id: string }>(
      "select subscriber_id from subscriptions where channel_id = $1 limit 500",
      [authorId],
    );
    const label = title ? '"' + title.slice(0, 60) + '"' : "a new post";
    const msg = authorName + " uploaded " + label;
    await Promise.all(
      subs.map((s) =>
        notifyUser({
          userId: s.subscriber_id,
          actorId: authorId,
          kind: "upload",
          postId,
          message: msg,
        }),
      ),
    );
  } catch {
    // non-fatal
  }
}

export type EarnedBadge = { id: string; emoji: string; label: string };

export function computeEarnedBadges(stats: {
  visitStreak: number;
  uploadStreak: number;
  postCount: number;
  subscriberCount: number;
  totalViews: number;
}): EarnedBadge[] {
  const out: EarnedBadge[] = [];
  if (stats.postCount >= 1) out.push({ id: "first-upload", emoji: "🚀", label: "First Upload" });
  if (stats.postCount >= 5) out.push({ id: "prolific", emoji: "🎥", label: "5+ Uploads" });
  if (stats.visitStreak >= 3) out.push({ id: "visit-3", emoji: "🔥", label: stats.visitStreak + "d Visit Streak" });
  if (stats.uploadStreak >= 2) out.push({ id: "upload-2", emoji: "⚡", label: stats.uploadStreak + "d Upload Streak" });
  if (stats.subscriberCount >= 5) out.push({ id: "rising", emoji: "🌟", label: "Rising Channel" });
  if (stats.totalViews >= 50) out.push({ id: "views-50", emoji: "👀", label: "50+ Views" });
  return out;
}
