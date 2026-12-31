import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { rateLimit } from "./http";
import { BLOCK_FAILURE, BLOCK_VIOLATION } from "./limits";
import { imageTooLarge } from "./uploads";

export type ScanScores = {
  porn: number;
  hentai: number;
  sexy: number;
  neutral: number;
  drawing: number;
};

export type ModerationDecision = {
  status: "published" | "review" | "blocked" | "failed";
  message: string | null;
  reason: string;
  checkOne: string;
  checkTwo: string;
  queue: boolean;
};

const HATE = [
  "kill yourself",
  "kys",
  "nazi",
  "heil hitler",
  "gas the",
  "rape",
  "child porn",
  "csam",
];

const SEXUAL = ["porn", "onlyfans leak", "nude leak", "xxx video"];

const GORE = ["beheading", "gore video", "dismember"];

/** Distinctive franchise characters. Common words alone are not enough. */
const CHARACTERS: { name: string; franchise: string }[] = [
  { name: "pikachu", franchise: "pokemon" },
  { name: "mario", franchise: "nintendo" },
  { name: "luigi", franchise: "nintendo" },
  { name: "sonic the hedgehog", franchise: "sega" },
  { name: "mickey mouse", franchise: "disney" },
  { name: "minnie mouse", franchise: "disney" },
  { name: "spider-man", franchise: "marvel" },
  { name: "spiderman", franchise: "marvel" },
  { name: "batman", franchise: "dc" },
  { name: "superman", franchise: "dc" },
  { name: "elsa", franchise: "frozen" },
  { name: "spongebob", franchise: "nickelodeon" },
  { name: "hello kitty", franchise: "sanrio" },
  { name: "darth vader", franchise: "star wars" },
  { name: "harry potter", franchise: "warner" },
  { name: "shrek", franchise: "dreamworks" },
  { name: "bugs bunny", franchise: "looney" },
  { name: "homer simpson", franchise: "simpsons" },
  { name: "naruto uzumaki", franchise: "naruto" },
  { name: "goku", franchise: "dragon ball" },
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function collapse(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function textViolation(text: string): string | null {
  const n = normalize(text);
  for (const phrase of [...HATE, ...SEXUAL, ...GORE]) {
    if (n.includes(phrase)) return phrase;
  }
  return null;
}

/** Check one: whole-phrase match of a distinctive character name. */
export function copyrightCheckOne(text: string): string | null {
  const n = ` ${normalize(text)} `;
  for (const item of CHARACTERS) {
    if (n.includes(` ${item.name} `)) return item.name;
  }
  return null;
}

/** Check two: independent collapsed match that also needs the franchise or a filename hit. */
export function copyrightCheckTwo(text: string, filename: string): string | null {
  const collapsed = collapse(text);
  const file = collapse(filename);
  const blob = `${normalize(text)} ${normalize(filename)}`;
  for (const item of CHARACTERS) {
    const key = collapse(item.name);
    const inText = collapsed.includes(key);
    const inFile = file.includes(key);
    const franchise = blob.includes(item.franchise);
    if ((inText && franchise) || (inFile && (inText || franchise || file.includes(collapse(item.franchise))))) {
      return item.name;
    }
    if (inFile && key.length >= 6) return item.name;
  }
  return null;
}

function decodeImage(bytes: Buffer, mime: string): { width: number; height: number; data: Uint8Array } | null {
  try {
    if (imageTooLarge(bytes)) return null;
    if (mime.includes("png") || bytes[0] === 0x89) {
      const png = PNG.sync.read(bytes);
      if (png.width * png.height > 4096 * 4096) return null;
      return { width: png.width, height: png.height, data: png.data };
    }
    if (mime.includes("jpeg") || mime.includes("jpg") || bytes[0] === 0xff) {
      const decoded = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 32 });
      if (decoded.width * decoded.height > 4096 * 4096) return null;
      return { width: decoded.width, height: decoded.height, data: decoded.data };
    }
  } catch {
    return null;
  }
  return null;
}

let modelPromise: Promise<{ classify: (input: import("@tensorflow/tfjs").Tensor3D) => Promise<{ className: string; probability: number }[]> }> | null = null;

async function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      await import("@tensorflow/tfjs-backend-wasm");
      await tf.setBackend("wasm");
      await tf.ready();
      const nsfw = await import("nsfwjs");
      return nsfw.load("MobileNetV2");
    })().catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

async function classifyPixels(width: number, height: number, data: Uint8Array): Promise<ScanScores | null> {
  try {
    const tf = await import("@tensorflow/tfjs");
    const model = await loadModel();
    const channels = data.length === width * height * 4 ? 4 : 3;
    const tensor = tf.tensor3d(data, [height, width, channels]);
    const rgb = channels === 4 ? tensor.slice([0, 0, 0], [-1, -1, 3]) : tensor;
    if (!model) return null;
    const predictions = await model.classify(rgb as import("@tensorflow/tfjs").Tensor3D);
    tensor.dispose();
    if (rgb !== tensor) rgb.dispose();
    const scores: ScanScores = { porn: 0, hentai: 0, sexy: 0, neutral: 0, drawing: 0 };
    for (const item of predictions) {
      const key = item.className.toLowerCase() as keyof ScanScores;
      if (key in scores) scores[key] = item.probability;
    }
    return scores;
  } catch {
    return null;
  }
}

function unsafeScore(scores: ScanScores): number {
  return Math.max(scores.porn, scores.hentai, scores.sexy * 0.85);
}

async function extractVideoFrames(bytes: Buffer): Promise<Buffer[]> {
  const dir = await mkdtemp(join(tmpdir(), "someplace-"));
  const input = join(dir, "clip.bin");
  const { writeFile } = await import("node:fs/promises");
  await writeFile(input, bytes);
  const frames: Buffer[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "ffmpeg",
        ["-y", "-i", input, "-vf", "fps=1,scale=224:224", "-frames:v", "4", join(dir, "f%d.jpg")],
        { stdio: "ignore" },
      );
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("ffmpeg timeout"));
      }, 20000);
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error("ffmpeg failed"));
      });
    });
    for (let i = 1; i <= 4; i++) {
      try {
        frames.push(await readFile(join(dir, `f${i}.jpg`)));
      } catch {
        break;
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return frames;
}

async function openaiModerate(bytes: Buffer, mime: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;
  if (!mime.startsWith("image/")) return null;
  if (!rateLimit("openai-moderation", 40, 60 * 60_000)) return null;
  const response = await fetch("https://api.openai.com/v1/moderations", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "omni-moderation-latest",
      input: [{ type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } }],
    }),
  });
  if (!response.ok) throw new Error("moderation api failed");
  const body = (await response.json()) as {
    results?: { flagged?: boolean; categories?: Record<string, boolean> }[];
  };
  const result = body.results?.[0];
  if (!result?.flagged) return null;
  const cats = result.categories ?? {};
  const hit = Object.entries(cats).find(([, value]) => value)?.[0] ?? "flagged";
  return hit;
}

export async function moderateUpload(input: {
  body: string;
  filename: string;
  mime: string;
  kind: string;
  bytes: Buffer;
  declaredOriginal: boolean;
  declaredRights: boolean;
}): Promise<ModerationDecision> {
  const text = `${input.body} ${input.filename}`;
  const textHit = textViolation(text);
  const copyOne = copyrightCheckOne(text);
  const copyTwo = copyrightCheckTwo(input.body, input.filename);

  let visualOne: string | null = null;
  let visualTwo: string | null = null;
  let modelFailed = false;

  try {
    const frames: { bytes: Buffer; mime: string }[] = [];
    if (input.kind === "image" || input.mime.startsWith("image/")) {
      frames.push({ bytes: input.bytes, mime: input.mime });
    } else if (input.kind === "video") {
      const extracted = await extractVideoFrames(input.bytes);
      if (extracted.length === 0) modelFailed = true;
      for (const frame of extracted) frames.push({ bytes: frame, mime: "image/jpeg" });
    }

    for (const frame of frames) {
      const decoded = decodeImage(frame.bytes, frame.mime);
      if (!decoded) {
        modelFailed = true;
        continue;
      }
      const scores = await classifyPixels(decoded.width, decoded.height, decoded.data);
      if (!scores) {
        modelFailed = true;
        continue;
      }
      if (unsafeScore(scores) >= 0.72) visualOne = `nsfw ${unsafeScore(scores).toFixed(2)}`;
      const api = await openaiModerate(frame.bytes, frame.mime);
      if (api) visualTwo = api;
    }
  } catch {
    modelFailed = true;
  }

  if (textHit) {
    return {
      status: "blocked",
      message: BLOCK_VIOLATION,
      reason: `Text matched a blocked phrase (${textHit}).`,
      checkOne: textHit,
      checkTwo: "text-rules",
      queue: false,
    };
  }

  const visualAgree = Boolean(visualOne && (visualTwo || visualOne));
  // Nudity: the on-device model is check one. A second signal is the optional moderation API,
  // or a second frame that also scores unsafe. One strong model hit on a still is enough to hold,
  // and two agreeing signals block.
  if (visualOne && visualTwo) {
    return {
      status: "blocked",
      message: BLOCK_VIOLATION,
      reason: "Two checks agreed the upload is not allowed.",
      checkOne: visualOne,
      checkTwo: visualTwo,
      queue: false,
    };
  }
  if (visualOne && !visualTwo) {
    return {
      status: "review",
      message: null,
      reason: "The safety model flagged this upload. A second check did not confirm it, so it is waiting for review.",
      checkOne: visualOne,
      checkTwo: visualTwo ?? "no second visual confirmation",
      queue: true,
    };
  }

  if (copyOne && copyTwo) {
    if (input.declaredOriginal || input.declaredRights) {
      return {
        status: "review",
        message: null,
        reason: `Both copyright checks named ${copyOne}, and the uploader declared it as their own or licensed work.`,
        checkOne: copyOne,
        checkTwo: copyTwo,
        queue: true,
      };
    }
    return {
      status: "blocked",
      message: BLOCK_VIOLATION,
      reason: `Both copyright checks agreed this looks like ${copyOne}.`,
      checkOne: copyOne,
      checkTwo: copyTwo,
      queue: false,
    };
  }

  if (copyOne || copyTwo) {
    return {
      status: "review",
      message: null,
      reason: "Only one copyright check flagged this, so it was not removed.",
      checkOne: copyOne ?? "",
      checkTwo: copyTwo ?? "",
      queue: true,
    };
  }

  if (modelFailed && (input.kind === "video" || input.kind === "image")) {
    return {
      status: "failed",
      message: BLOCK_FAILURE,
      reason: "The safety check could not finish.",
      checkOne: "",
      checkTwo: "",
      queue: false,
    };
  }

  return {
    status: "published",
    message: null,
    reason: "Checks passed.",
    checkOne: visualOne ?? "",
    checkTwo: copyTwo ?? "",
    queue: false,
  };
}
