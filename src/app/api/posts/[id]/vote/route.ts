import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to vote.", 401);
  const { id } = await context.params;
  const payload = (await request.json().catch(() => null)) as { optionIndex?: number } | null;
  const idx = Number(payload?.optionIndex);
  const post = await sql<{ poll_options: string[] }>(
    "select coalesce(poll_options, '[]'::jsonb) as poll_options from posts where id = $1 and status = 'published'",
    [id],
  );
  const options = Array.isArray(post[0]?.poll_options) ? post[0].poll_options : [];
  if (!options.length || !Number.isInteger(idx) || idx < 0 || idx >= options.length) {
    return bad("Invalid poll option.");
  }
  await sql(
    `insert into poll_votes (post_id, user_id, option_index)
     values ($1, $2, $3)
     on conflict (post_id, user_id) do update set option_index = $3`,
    [id, user.id, idx],
  );
  const rows = await sql<{ option_index: number; cnt: string }>(
    "select option_index, count(*)::text as cnt from poll_votes where post_id = $1 group by option_index",
    [id],
  );
  const pollCounts = options.map((_, i) => Number(rows.find((r) => r.option_index === i)?.cnt ?? 0));
  return json({ ok: true, pollCounts, myPollVote: idx });
}
