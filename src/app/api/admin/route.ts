import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { BLOCK_VIOLATION } from "@/lib/limits";

export async function GET() {
  const user = await currentUser();
  if (!user?.isAdmin) return bad("Admins only.", 403);
  const items = await sql(
    `select m.id, m.kind, m.reason, m.check_one, m.check_two, m.status, m.created_at, m.post_id, u.username
     from moderation_items m join users u on u.id = m.author_id
     order by m.created_at desc limit 80`,
  );
  const reports = await sql(
    `select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, u.username
     from reports r join users u on u.id = r.reporter_id
     order by r.created_at desc limit 80`,
  );
  const posts = await sql(
    `select p.id, p.body, p.status, p.created_at, u.username
     from posts p join users u on u.id = p.author_id
     where p.status = 'published'
     order by p.created_at desc limit 40`,
  );
  return json({ items, reports, posts });
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    id?: string;
    claim?: string;
  } | null;

  if (body?.action === "claim") {
    if (!user) return bad("Sign in first.", 401);
    const expected = process.env.SOMEPLACE_ADMIN_CLAIM?.trim() ?? "";
    if (!expected || body.claim !== expected) return bad("That claim code did not match.", 403);
    await sql("update users set is_admin = true where id = $1", [user.id]);
    return json({ ok: true });
  }

  if (!user?.isAdmin) return bad("Admins only.", 403);
  const id = body?.id ?? "";
  if (body?.action === "approve") {
    const item = await sql<{ post_id: string | null }>("select post_id from moderation_items where id = $1", [id]);
    if (item[0]?.post_id) await sql("update posts set status = 'published', block_message = null where id = $1", [item[0].post_id]);
    await sql("update moderation_items set status = 'approved' where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove") {
    const item = await sql<{ post_id: string | null }>("select post_id from moderation_items where id = $1", [id]);
    if (item[0]?.post_id) {
      await sql("update posts set status = 'blocked', block_message = $2 where id = $1", [item[0].post_id, BLOCK_VIOLATION]);
    }
    await sql("update moderation_items set status = 'removed' where id = $1", [id]);
    return json({ ok: true });
  }
  if (body?.action === "remove-post") {
    const postId = body.id ?? "";
    const post = await sql("select 1 from posts where id = $1", [postId]);
    if (!post.length) return bad("Post not found.", 404);
    await sql("update posts set status = 'removed', block_message = $2 where id = $1", [postId, BLOCK_VIOLATION]);
    await sql("update reports set status = 'closed' where target_type = 'post' and target_id = $1 and status = 'open'", [postId]);
    return json({ ok: true });
  }
  if (body?.action === "close-report") {
    await sql("update reports set status = 'closed' where id = $1", [id]);
    return json({ ok: true });
  }
  return bad("Unknown action.");
}
