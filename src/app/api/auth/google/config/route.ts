import { getGoogleClientId } from "@/lib/google";
import { json } from "@/lib/http";

export async function GET() {
  const clientId = getGoogleClientId();
  return json({ enabled: Boolean(clientId), clientId });
}
