import jpeg from "jpeg-js";
import { currentUser } from "@/lib/auth";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { safeModerateUpload } from "@/lib/moderation";
import { checkImagePrompt, PROMPT_BLOCK_MESSAGE } from "@/lib/ai-prompt-policy";

export const runtime = "nodejs";
export const maxDuration = 120;

const HOUR = 60 * 60_000;
const PER_USER_PER_HOUR = 20;
// Pollinations' free no-key route allows about one image every 45 seconds per server IP.
const PROVIDER_GAP_MS = 46_000;
const MAX_WAIT_MS = 55_000;

const STYLES: Record<string, string> = {
  pixel: "pixel art, 16-bit retro game sprite style, crisp pixels",
  cartoon: "cartoon style, bold outlines, vibrant colors, animated movie look",
  realistic: "photorealistic photo, highly detailed, natural lighting",
  anime: "anime style, Japanese animation, cel shaded",
  "3d": "3D render, Pixar-like, soft lighting, octane render",
};

const usage = new Map<string, number[]>();

function usedInHour(userId: string): number[] {
  const now = Date.now();
  const list = (usage.get(userId) ?? []).filter((t) => now - t < HOUR);
  usage.set(userId, list);
  return list;
}

let providerNextAt = 0;
let chain: Promise<void> = Promise.resolve();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Waits for the shared free-provider slot. Returns seconds to retry if the wait would be too long. */
async function takeProviderSlot(): Promise<number> {
  let retry = 0;
  const run = chain.then(async () => {
    const wait = providerNextAt - Date.now();
    if (wait > MAX_WAIT_MS) {
      retry = Math.ceil(wait / 1000);
      return;
    }
    if (wait > 0) await sleep(wait);
    providerNextAt = Date.now() + PROVIDER_GAP_MS;
  });
  chain = run.catch(() => undefined);
  await run;
  return retry;
}

function cropWatermark(bytes: Buffer): Buffer {
  try {
    const img = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 64 });
    const cut = Math.max(24, Math.round(img.height * 0.065));
    const height = img.height - cut;
    if (height < 64) return bytes;
    const data = img.data.subarray(0, img.width * height * 4);
    return jpeg.encode({ data, width: img.width, height }, 90).data;
  } catch {
    return bytes;
  }
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to make AI pictures.", 401);

  const body = (await request.json().catch(() => null)) as { prompt?: string; style?: string; seed?: number } | null;
  const prompt = String(body?.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const style = String(body?.style ?? "cartoon");
  if (prompt.length < 2) return bad("Type what you want to see, like \"a dragon flying over a castle\".");
  if (!(style in STYLES)) return bad("Pick a style from the list.");

  const check = checkImagePrompt(prompt);
  if (check.blocked) return bad(PROMPT_BLOCK_MESSAGE, 422);

  const used = usedInHour(user.id);
  if (used.length >= PER_USER_PER_HOUR) {
    const waitMin = Math.max(1, Math.ceil((HOUR - (Date.now() - used[0])) / 60_000));
    return bad("You've made all 20 AI pictures for this hour. Try again in about " + waitMin + " min.", 429);
  }

  const retry = await takeProviderSlot();
  if (retry > 0) {
    return json({ error: "The free AI picture service is busy right now. Try again in about " + retry + " seconds.", retryAfter: retry }, 429);
  }

  const seed = Number.isFinite(body?.seed) ? Math.abs(Math.floor(Number(body?.seed))) % 1_000_000 : Math.floor(Math.random() * 1_000_000);
  const fullPrompt = STYLES[style] + ", " + prompt + ". Fully clothed characters wearing long-sleeved jackets, shirts and long pants. Intact, unharmed characters. Clean, family-friendly spooky scene.";
  const url =
    "https://image.pollinations.ai/prompt/" + encodeURIComponent(fullPrompt) +
    "?width=768&height=768&seed=" + seed + "&nologo=false&referrer=someplace";

  let bytes: Buffer;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(50_000), headers: { accept: "image/*" } });
    const type = response.headers.get("content-type") ?? "";
    if (response.status === 402 || response.status === 429) {
      const text = await response.text().catch(() => "");
      const after = Number(/retry after (\d+)/i.exec(text)?.[1] ?? 45);
      providerNextAt = Date.now() + Math.max(5, after) * 1000;
      return json({ error: "The free AI picture service is busy right now. Try again in about " + Math.max(5, after) + " seconds.", retryAfter: Math.max(5, after) }, 429);
    }
    if (!response.ok || !type.startsWith("image/")) {
      providerNextAt = Math.min(providerNextAt, Date.now() + 5_000);
      return bad("The AI picture service didn't answer properly. Please try again in a moment.", 502);
    }
    bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 1000) throw new Error("empty image");
  } catch {
    providerNextAt = Math.min(providerNextAt, Date.now() + 5_000);
    return bad("The AI picture service took too long or couldn't be reached. Please try again.", 504);
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8) bytes = cropWatermark(bytes);

  // Same image moderation as uploads. Errors and timeouts fail open (published) per site policy.
  const decision = await safeModerateUpload(
    { aiGenerated: true, body: "", filename: "ai-picture.jpg", mime: "image/jpeg", kind: "image", bytes, declaredOriginal: true, declaredRights: true },
    20000,
  );
  usedInHour(user.id).push(Date.now());
  if (decision.status === "blocked") {
    console.warn("AI picture blocked by moderation:", decision.checkOne, decision.checkTwo);
    return bad("The safety check found content that isn't suitable for kids in that picture, so it wasn't shown. Try a different idea.", 422);
  }

  const remaining = PER_USER_PER_HOUR - usedInHour(user.id).length;
  return json({ ok: true, image: "data:image/jpeg;base64," + bytes.toString("base64"), seed, remaining });
}
