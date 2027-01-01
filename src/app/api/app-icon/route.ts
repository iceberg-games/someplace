import { serveAppIcon } from "@/lib/app-icon-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const requested = Number(new URL(request.url).searchParams.get("size") || 180);
  const size = requested === 32 || requested === 192 || requested === 512 ? requested : 180;
  return serveAppIcon(size);
}
