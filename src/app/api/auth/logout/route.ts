import { ICON_COOKIE } from "@/lib/personalization";
import { clearSession } from "@/lib/auth";
import { clearBanNoticeCookie } from "@/lib/ban-notice";
import { assertSameOrigin, json } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await clearSession();
  await clearBanNoticeCookie();
  const res = json({ ok: true });
  res.cookies.set(ICON_COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
  return res;
}
