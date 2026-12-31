import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { inspectUpload, type UploadKind } from "./uploads";
import { LIMITS } from "./limits";

const run = promisify(execFile);
export const MAX_REQUEST_BYTES = 128 * 1024 * 1024;

export type PreparedUpload = {
  kind: UploadKind;
  mime: string;
  filename: string;
  bytes: Buffer;
};

export class UploadError extends Error {}

export async function prepareUpload(file: File): Promise<PreparedUpload> {
  if (file.size > LIMITS.video) {
    throw new UploadError("File too big (max 32 MB for video, 16 MB for 3D models, 12 MB for audio, 8 MB for images).");
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const result = inspectUpload(file, bytes);
  if ("error" in result) throw new UploadError(result.error);
  if (result.mime !== "image/heic") return { ...result, bytes };

  let dir: string | undefined;
  try {
    dir = await mkdtemp(join(tmpdir(), "someplace-heic-"));
    const input = join(dir, "input.heic");
    const output = join(dir, "output.jpg");
    await writeFile(input, bytes);
    try {
      await run("heif-convert", ["-q", "88", input, output], { timeout: 15000 });
    } catch {
      await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", input, "-frames:v", "1", output], { timeout: 10000 });
    }
    let converted = await readFile(output);
    if (converted.length > LIMITS.image) {
      const smaller = join(dir, "smaller.jpg");
      await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", output, "-vf", "scale='min(2560,iw)':-2", "-q:v", "4", smaller], { timeout: 10000 });
      converted = await readFile(smaller);
    }
    if (!converted.length || converted.length > LIMITS.image) throw new Error("conversion too large");
    const dot = result.filename.lastIndexOf(".");
    return { kind: "image", mime: "image/jpeg", filename: result.filename.slice(0, dot) + ".jpg", bytes: converted };
  } catch {
    throw new UploadError("This HEIC photo could not be converted. Please try uploading it as a JPG or PNG.");
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function readUploadForm(request: Request): Promise<FormData> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    throw new UploadError("Upload too big (max 128 MB total per post).");
  }
  try {
    return await request.formData();
  } catch {
    throw new UploadError("The upload could not be read. Check your connection and try again.");
  }
}
