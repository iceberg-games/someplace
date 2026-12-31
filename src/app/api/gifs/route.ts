import { currentUser } from "@/lib/auth";
import { gifProvider, searchGifs } from "@/lib/gifs";
import { bad, clientKey, json, rateLimit } from "@/lib/http";

export async function GET(request: Request) {
  if (!rateLimit(clientKey(request, "gifs"), 60, 60_000)) return bad("Please wait a moment and try again.", 429);
  if (gifProvider() !== "sample" && !rateLimit(clientKey(request, "gifs-hour"), 150, 60 * 60_000)) {
    return bad("Please wait a moment and try again.", 429);
  }
  const user = await currentUser();
  const q = new URL(request.url).searchParams.get("q") ?? "";
  try {
    const result = await searchGifs(q, user?.id ?? "guest");
    return json(result);
  } catch {
    return bad("Couldn't load GIFs. Please try again.", 502);
  }
}
