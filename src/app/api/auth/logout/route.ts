import { clearSession } from "@/lib/auth";
import { clearBanNoticeCookie } from "@/lib/ban-notice";
import { assertSameOrigin, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await clearSession();
  await clearBanNoticeCookie();
  return json({ ok: true });
}
