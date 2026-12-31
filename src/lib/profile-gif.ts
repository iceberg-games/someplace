import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { allowedGifUrl } from "@/lib/gifs";
import { UploadError } from "@/lib/prepare-upload";

export async function fetchProfileGif(url: string): Promise<File> {
  if (!allowedGifUrl(url)) throw new UploadError("Choose a GIF from the GIF picker.");
  const max = 8 * 1024 * 1024;
  if (/^\/sample-gifs\/(wave|spark|star)\.gif$/.test(url)) {
    const bytes = await readFile(join(process.cwd(), "public", url.slice(1)));
    return new File([new Uint8Array(bytes)], "profile.gif", { type: "image/gif" });
  }
  if (url.startsWith("/")) throw new UploadError("Choose a GIF from the GIF picker.");
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password || parsed.port) throw new UploadError("Choose a GIF from the GIF picker.");
    const response = await fetch(parsed, { redirect: "error", signal: AbortSignal.timeout(12000) });
    if (!response.ok || !response.body) throw new UploadError("Couldn't load that GIF. Please try another.");
    if (Number(response.headers.get("content-length") ?? 0) > max) throw new UploadError("GIF limit is 8 MB.");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > max) {
        await reader.cancel();
        throw new UploadError("GIF limit is 8 MB.");
      }
      chunks.push(part.value);
    }
    const bytes = Buffer.concat(chunks);
    const mime = bytes.subarray(0, 3).toString() === "GIF" ? "image/gif" :
      bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : "";
    if (!mime) throw new UploadError("That selection is not a GIF image. Please choose another.");
    return new File([new Uint8Array(bytes)], mime === "image/gif" ? "profile.gif" : "profile.webp", { type: mime });
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError("Couldn't load that GIF. Please try another.");
  }
}

