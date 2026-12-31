import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to repost.", 401);
  const { id } = await context.params;
  const source = await sql<{ id: string; status: string; author_id: string }>("select id, status, author_id from posts where id = $1", [id]);
  if (source[0]?.status !== "published") return bad("Post not found.", 404);
  const body = (await request.json().catch(() => null)) as { body?: string } | null;
  const postId = crypto.randomUUID();
  await sql(
    `insert into posts (id, author_id, body, status, repost_of) values ($1,$2,$3,'published',$4)`,
    [postId, user.id, (body?.body ?? "").slice(0, 280), id],
  );
  return json({ ok: true, id: postId });
}
