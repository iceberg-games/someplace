import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export type VideoMeta = {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  isShort: boolean;
  thumbnail: Buffer | null;
};

/**
 * Inspects a video buffer with ffprobe and optionally grabs a JPEG thumbnail frame with ffmpeg.
 * Never throws; returns nulls if ffprobe/ffmpeg fail or time out.
 */
export async function extractVideoMeta(bytes: Buffer, wantThumbnail: boolean): Promise<VideoMeta> {
  const result: VideoMeta = { durationSec: null, width: null, height: null, isShort: false, thumbnail: null };
  let dir: string | undefined;
  try {
    dir = await mkdtemp(join(tmpdir(), "someplace-vmeta-"));
    const input = join(dir, "video.bin");
    await writeFile(input, bytes);

    try {
      const { stdout } = await run(
        "ffprobe",
        [
          "-v", "error",
          "-select_streams", "v:0",
          "-show_entries", "stream=width,height:format=duration",
          "-of", "json",
          input,
        ],
        { timeout: 10000 },
      );
      const parsed = JSON.parse(stdout) as {
        streams?: { width?: number; height?: number }[];
        format?: { duration?: string };
      };
      const stream = parsed.streams?.[0];
      const dur = Number(parsed.format?.duration ?? 0);
      if (Number.isFinite(dur) && dur > 0) result.durationSec = Math.round(dur);
      if (stream?.width && stream?.height) {
        result.width = stream.width;
        result.height = stream.height;
      }
      if (result.durationSec !== null && result.durationSec <= 60) {
        result.isShort = true;
      }
    } catch {
      // ffprobe optional
    }

    if (wantThumbnail) {
      const out = join(dir, "thumb.jpg");
      const seekSec = result.durationSec && result.durationSec > 2 ? "1" : "0";
      try {
        await run(
          "ffmpeg",
          [
            "-nostdin", "-v", "error", "-y",
            "-ss", seekSec,
            "-i", input,
            "-frames:v", "1",
            "-vf", "scale='min(960,iw)':-2",
            "-q:v", "4",
            out,
          ],
          { timeout: 12000 },
        );
        const buf = await readFile(out).catch(() => null);
        if (buf && buf.length > 0 && buf.length < 4 * 1024 * 1024) {
          result.thumbnail = buf;
        }
      } catch {
        // ffmpeg thumbnail optional
      }
    }
  } catch {
    // ignore
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return result;
}
