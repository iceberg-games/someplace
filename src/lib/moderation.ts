import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jpeg from "jpeg-js";
import { rateLimit } from "./http";
import { BLOCK_VIOLATION } from "./limits";
import { graphicViolation, realLifeGore, violenceAgainstPeople } from "./kid-safety";
import { isGraphicImage, scanVisualSafety } from "./visual-safety";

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
  gameViolence?: boolean;
};

// Game violence is labeled separately for posts; real-life graphic gore is blocked.
const BLOCKED_TEXT = [
  "porn",
  "porno",
  "pornography",
  "pornographic",
  "child porn",
  "childporn",
  "child pornography",
  "csam",
  "onlyfans leak",
  "nude leak",
  "nudes leak",
  "send nudes",
  "xxx video",
  "sex video",
  "explicit sex",
  "explicit sexual",
  "having sex",
  "have sex",
  "hardcore sex",
  "sex tape",
  "sex scene",
  "explicit nudity",
  "uncensored nudity",
  "pornographic",
  "nude photos",
  "nude pictures",
  "rape video",
  "real beheading",
  "real execution video",
  "real gore",
  "real death video",
  "snuff film",
  "snuff video"
];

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

const MINOR_TEXT = /\b(?:child|children|kid|kids|minor|minors|underage|toddler|toddlers|infant|infants|baby|babies|preteen|preteens|pre teen|teen|teens|teenager|teenagers|little girl|little boy|young girl|young boy|schoolgirl|schoolboy|school girl|school boy|juvenile)\b|\b(?:[1-9]|1[0-7]) (?:years? old|year old|yr old|yo)\b/;
const SEXUAL_TEXT = /\b(?:sex|sexual|sexualized|sexualised|sexy|nude|nudes|nudity|naked|nsfw|porn\w*|hentai|erotic\w*|lewd|topless|nipples?|boobs|genitals?|intercourse|masturbat\w*|fetish|lingerie|seductive|horny|rape|raping|molest\w*|fondling|groping|undress\w*)\b/;

export function textViolation(text: string): string | null {
  const normalized = normalize(text.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/g, ""));
  if (/\b(?:loli|lolicon|shota|shotacon|csam)\b/.test(normalized) ||
      (MINOR_TEXT.test(normalized) && SEXUAL_TEXT.test(normalized))) {
    return "sexual content involving minors";
  }
  if (/\b(?:nude|nudes|nudity|naked|hentai|nsfw|blowjob|handjob|intercourse|masturbation|masturbating|orgy)\b/.test(normalized)) {
    return "explicit sexual content";
  }
  const graphic = realLifeGore(text);
  if (graphic) return graphic;
  const n = " " + normalize(text) + " ";
  for (const phrase of BLOCKED_TEXT) {
    if (n.includes(" " + phrase + " ")) return phrase;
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


function decodeJpeg(bytes: Buffer): { width: number; height: number; data: Uint8Array } | null {
  try {
    const decoded = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 32 });
    return { width: decoded.width, height: decoded.height, data: decoded.data };
  } catch {
    return null;
  }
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
    const tensor = tf.tensor3d(new Uint8Array(data), [height, width, channels]);
    const rgb = channels === 4 ? tensor.slice([0, 0, 0], [-1, -1, 3]) : tensor;
    try {
      if (!model) return null;
      const predictions = await model.classify(rgb as import("@tensorflow/tfjs").Tensor3D);
      const scores: ScanScores = { porn: 0, hentai: 0, sexy: 0, neutral: 0, drawing: 0 };
      for (const item of predictions) {
        const key = item.className.toLowerCase() as keyof ScanScores;
        if (key in scores) scores[key] = item.probability;
      }
      return scores;
    } finally {
      tensor.dispose();
      if (rgb !== tensor) rgb.dispose();
    }
  } catch {
    return null;
  }
}

async function extractFrames(bytes: Buffer, kind: string): Promise<Buffer[]> {
  const dir = await mkdtemp(join(tmpdir(), "someplace-"));
  const input = join(dir, "clip.bin");
  try {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(input, bytes);
    const animated = kind === "video" || bytes.subarray(0, 3).toString() === "GIF" ||
      (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP");
    const filter = animated
      ? "select='isnan(prev_selected_t)+gte(t-prev_selected_t,1)',scale=224:224"
      : "scale=224:224";
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "ffmpeg",
        ["-nostdin", "-v", "error", "-y", "-protocol_whitelist", "file,pipe", "-i", input,
          "-an", "-vf", filter, "-fps_mode", "passthrough", "-frames:v", animated ? "4" : "1",
          join(dir, "f%d.jpg")],
        { stdio: "ignore" },
      );
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("ffmpeg timeout"));
      }, 10000);
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error("ffmpeg failed"));
      });
    });
    const frames: Buffer[] = [];
    for (let i = 1; i <= 4; i++) {
      try {
        frames.push(await readFile(join(dir, "f" + i + ".jpg")));
      } catch {
        break;
      }
    }
    return frames;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

type Scan = { clear: string | null; uncertain: string | null; failed: boolean; gameViolence?: boolean; allowGameViolence?: boolean };

async function openaiModerate(bytes: Buffer, scan: Scan): Promise<void> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return;
  if (!rateLimit("openai-moderation", 40, 60 * 60_000)) {
    scan.failed = true;
    return;
  }
  try {
    const response = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: "omni-moderation-latest",
        input: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64," + bytes.toString("base64") } }],
      }),
    });
    if (!response.ok) throw new Error("moderation api failed");
    const body = (await response.json()) as {
      results?: { flagged?: boolean; categories?: Record<string, boolean>; category_scores?: Record<string, number> }[];
    };
    const result = body.results?.[0];
    if (!result) throw new Error("moderation api returned no result");
    const cats = result.categories ?? {};
    for (const category of ["sexual", "sexual/minors"]) {
      if (cats[category]) {
        if (category === "sexual/minors") {
          scan.clear = "second check: sexual/minors";
          continue;
        }
        const score = result.category_scores?.[category];
        if (score === undefined || score >= 0.85) scan.clear = "second check: " + category;
        else scan.uncertain = "second check: " + category;
      }
    }
    if (cats["violence/graphic"]) {
      if (scan.allowGameViolence) scan.gameViolence = true;
      else scan.clear = "second check: violence/graphic";
    }
  } catch {
    scan.failed = true;
  }
}

export type ModerationInput = {
  body: string;
  filename: string;
  mime: string;
  kind: string;
  bytes: Buffer;
  declaredOriginal: boolean;
  declaredRights: boolean;
  postUpload?: boolean;
  aiGenerated?: boolean;
  gameContent?: boolean;
  selfTaggedGameViolence?: boolean;
};

function allowed(reason = "Checks passed.", queue = false, checkOne = "", checkTwo = ""): ModerationDecision {
  return { status: "published", message: null, reason, checkOne, checkTwo, queue };
}

async function scanUpload(input: ModerationInput, textHit: string | null): Promise<ModerationDecision> {
  if (textHit) {
    return {
      status: "blocked",
      message: BLOCK_VIOLATION,
      reason: "Text matched a blocked phrase (" + textHit + ").",
      checkOne: textHit,
      checkTwo: "text-rules",
      queue: false,
    };
  }

  const text = input.body + " " + input.filename;
  const copyOne = copyrightCheckOne(text);
  const copyTwo = copyrightCheckTwo(input.body, input.filename);
  const scan: Scan = { clear: null, uncertain: null, failed: false };
  const detectedText = graphicViolation(text) ?? violenceAgainstPeople(text);
  scan.allowGameViolence = Boolean(input.postUpload && (input.gameContent || input.selfTaggedGameViolence));
  if (input.postUpload) {
    scan.gameViolence = Boolean(input.selfTaggedGameViolence || detectedText);
  } else if (detectedText) {
    // Profile pictures and other media without a warning card stay safe for everyone.
    return { status: "blocked", message: BLOCK_VIOLATION, reason: "Graphic content is only allowed in labeled game posts.", checkOne: detectedText, checkTwo: "text-rules", queue: false };
  }

  try {
    const visual = input.kind === "image" || input.kind === "video" || input.mime.startsWith("image/");
    if (visual) {
      let frames: Buffer[] = [];
      try {
        frames = await extractFrames(input.bytes, input.kind);
      } catch {
        scan.failed = true;
      }
      if (!frames.length) scan.failed = true;
      for (const frame of frames) {
        const decoded = decodeJpeg(frame);
        const scores = decoded ? await classifyPixels(decoded.width, decoded.height, decoded.data) : null;
        if (!scores) {
          scan.failed = true;
        } else {
          // Ignore the broad "sexy" category: it often flags ordinary photos and drawings.
          const explicit = Math.max(scores.porn, scores.hentai);
          if (explicit >= (input.postUpload ? 0.95 : 0.9)) {
            if (!input.postUpload) scan.clear = "nsfw " + explicit.toFixed(2);
          }
          else if (explicit >= 0.72) scan.uncertain = "uncertain nsfw " + explicit.toFixed(2);
        }
        try {
          const visualSafety = await scanVisualSafety(frame);
          const markedGame = Boolean(input.postUpload && (input.selfTaggedGameViolence || input.gameContent));
          if (visualSafety.gore >= 0.45 && (input.aiGenerated ? visualSafety.gore >= 0.8 : (markedGame || isGraphicImage(visualSafety)))) {
            if (!input.postUpload) {
              scan.clear = "graphic violence " + visualSafety.gore.toFixed(2);
            } else if (visualSafety.photo >= 0.5 && !markedGame) {
              // Photorealistic gore without any indication that it is a video game is blocked.
              scan.clear = "real-life graphic violence " + visualSafety.gore.toFixed(2);
            } else {
              scan.gameViolence = true;
              if (visualSafety.photo >= 0.8) scan.uncertain = "Realistic graphic image labeled as game violence; review for real-life content.";
            }
          }
          if (input.postUpload) {
            // Use the explicit-content classifier; swimsuit, romance and suggestive
            // clothed images are allowed. Combine classifiers for borderline results.
            const legacy = scores ? Math.max(scores.porn, scores.hentai) : 0;
            const e = visualSafety.sexual;
            const photo = visualSafety.photo >= 0.5;
            const explicitContent = e >= (photo ? 0.8 : 0.94)
              || (e >= (photo ? 0.43 : 0.65) && legacy >= 0.55)
              || (legacy >= 0.97 && e >= 0.25);
            if (explicitContent) scan.clear = "sexual content " + e.toFixed(2);
          } else {
            const cut = input.aiGenerated ? (visualSafety.photo >= 0.5 ? 0.5 : 0.75) : (visualSafety.photo >= 0.5 ? 0.5 : 0.935);
            if (visualSafety.sexual >= cut) scan.clear = "sexual content " + visualSafety.sexual.toFixed(2);
          }
        } catch (error) {
          if (input.postUpload && scores && Math.max(scores.porn, scores.hentai) >= 0.95) {
            scan.clear = "nsfw " + Math.max(scores.porn, scores.hentai).toFixed(2);
          }
          console.error("Visual safety check failed", error instanceof Error ? error.message : "unknown error");
          scan.failed = true;
        }
        if (!scan.clear) await openaiModerate(frame, scan);
        if (scan.clear) break;
      }
    }
  } catch {
    scan.failed = true;
  }

  if (scan.clear) {
    return {
      status: "blocked",
      message: BLOCK_VIOLATION,
      reason: scan.clear.includes("gore") || scan.clear.includes("violence") ? "The safety check found graphic violence that is not allowed." : "The safety check found clear sexual or nude content.",
      checkOne: scan.clear,
      checkTwo: scan.uncertain ?? "",
      queue: true,
    };
  }
  if (scan.gameViolence) {
    return {
      ...allowed("Labeled as Game violence.", Boolean(scan.uncertain || scan.failed || copyOne || copyTwo), scan.uncertain ?? copyOne ?? "", copyTwo ?? ""),
      gameViolence: true,
    };
  }
  if (copyOne || copyTwo) {
    return allowed(
      "Possible copyrighted character (" + (copyOne ?? copyTwo) + "). Published and flagged for admin review because it may be the user's own.",
      true, copyOne ?? "", copyTwo ?? "",
    );
  }
  if (scan.uncertain) return allowed("The safety check was unsure. Published and flagged for admin review.", true, scan.uncertain);
  if (scan.failed)
    return { ...allowed("The safety check could not finish. Published and flagged for admin review.", true), gameViolence: Boolean(input.postUpload && (input.selfTaggedGameViolence || graphicViolation(text) || violenceAgainstPeople(text))) };
  return allowed();
}

/** Moderation errors and timeouts never prevent an otherwise valid upload. */
export async function moderateUpload(input: ModerationInput, timeoutMs = 20000): Promise<ModerationDecision> {
  let textHit: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    textHit = textViolation(input.body + " " + input.filename);
    const timeout = new Promise<ModerationDecision>((resolve) => {
      timer = setTimeout(() => {
        const text = input.body + " " + input.filename;
        const gameViolence = Boolean(input.postUpload && (input.selfTaggedGameViolence || graphicViolation(text) || violenceAgainstPeople(text)));
        resolve({ ...allowed("The safety check timed out. Published and flagged for admin review.", true), gameViolence });
      }, timeoutMs);
    });
    return await Promise.race([scanUpload(input, textHit), timeout]);
  } catch {
    if (textHit) {
      return { status: "blocked", message: BLOCK_VIOLATION, reason: "Text matched a blocked phrase.", checkOne: textHit, checkTwo: "text-rules", queue: false };
    }
    const text = input.body + " " + input.filename;
    return { ...allowed("The safety check could not finish. Published and flagged for admin review.", true), gameViolence: Boolean(input.postUpload && (input.selfTaggedGameViolence || graphicViolation(text) || violenceAgainstPeople(text))) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function safeModerateUpload(input: ModerationInput, timeoutMs?: number): Promise<ModerationDecision> {
  try {
    const decision = await moderateUpload(input, timeoutMs);
    if (decision.status === "review" || decision.status === "failed") {
      return allowed(decision.reason, true, decision.checkOne, decision.checkTwo);
    }
    return decision;
  } catch {
    const text = input.body + " " + input.filename;
    return { ...allowed("The safety check could not finish. Published and flagged for admin review.", true), gameViolence: Boolean(input.postUpload && (input.selfTaggedGameViolence || graphicViolation(text) || violenceAgainstPeople(text))) };
  }
}
