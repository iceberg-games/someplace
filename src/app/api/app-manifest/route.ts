import { chosenAppIcon, dynamicManifest } from "@/lib/app-icon-server";
export const dynamic = "force-dynamic";
export async function GET() {
  const icon = await chosenAppIcon();
  return new Response(JSON.stringify(dynamicManifest(icon)), {
    headers: { "content-type":"application/manifest+json", "cache-control":"private, no-store", "vary":"Cookie" },
  });
}
