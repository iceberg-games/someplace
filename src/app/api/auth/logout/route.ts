import { clearSession } from "@/lib/auth";
import { assertSameOrigin, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await clearSession();
  return json({ ok: true });
}
