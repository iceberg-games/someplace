import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to report.", 401);
  const body = (await request.json().catch(() => null)) as { targetType?: string; targetId?: string; reason?: string } | null;
  const targetType = body?.targetType === "profile" ? "profile" : body?.targetType === "post" ? "post" : "";
  const targetId = body?.targetId ?? "";
  const reason = (body?.reason ?? "").trim().slice(0, 280);
  if (!targetType || !targetId || reason.length < 3) return bad("Add a short reason.");
  await sql(
    "insert into reports (id, reporter_id, target_type, target_id, reason) values ($1,$2,$3,$4,$5)",
    [crypto.randomUUID(), user.id, targetType, targetId, reason],
  );
  return json({ ok: true });
}
