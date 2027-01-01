import { sql } from "./db";
import { notifyUser } from "./streaks";

const MENTION_RE = /(^|[^a-zA-Z0-9_@/])@([a-zA-Z0-9_]{3,20})(?![a-zA-Z0-9_])/g;

export function extractMentions(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(MENTION_RE)) found.add(match[2].toLowerCase());
  return [...found].slice(0, 10);
}

/** Notify every existing user @mentioned in a post or comment. Never throws. */
export async function notifyMentions(opts: {
  text: string;
  actorId: string;
  actorUsername: string;
  postId: string;
  where: "post" | "comment";
  skipUserIds?: (string | null | undefined)[];
}): Promise<void> {
  try {
    const names = extractMentions(opts.text || "");
    if (!names.length) return;
    const rows = await sql<{ id: string }>(
      "select id from users where lower(username) = any($1::text[]) and is_banned = false",
      [names],
    );
    const skip = new Set((opts.skipUserIds ?? []).filter(Boolean) as string[]);
    await Promise.all(
      rows
        .filter((r) => !skip.has(r.id))
        .map((r) =>
          notifyUser({
            userId: r.id,
            actorId: opts.actorId,
            kind: "mention",
            postId: opts.postId,
            message: `@${opts.actorUsername} mentioned you in a ${opts.where}`,
          }),
        ),
    );
  } catch {
    // non-fatal
  }
}
