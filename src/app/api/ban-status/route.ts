import { json } from "@/lib/http";
import { readBanNotice } from "@/lib/ban-notice";

export const dynamic = "force-dynamic";

export async function GET() {
  const notice = await readBanNotice();
  if (!notice) return json({ banned: false });
  return json({
    banned: true,
    reason: notice.reason,
    avatar: notice.avatarId ? "/api/ban-status/avatar?v=" + encodeURIComponent(notice.avatarId) : null,
  });
}
