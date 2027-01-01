import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

type Ort = typeof import("onnxruntime-node");
let session: Promise<{ ort: Ort; model: import("onnxruntime-node").InferenceSession }> | null = null;

function load() {
  session ??= (async () => {
    const ort = await import("onnxruntime-node");
    const bytes = await readFile(join(process.cwd(), "models", "visual-safety.onnx"));
    const model = await ort.InferenceSession.create(bytes, { executionProviders: ["cpu"], intraOpNumThreads: 1, interOpNumThreads: 1 });
    return { ort, model };
  })().catch((error) => {
    session = null;
    throw error;
  });
  return session;
}

export type VisualSafety = { sexual: number; gore: number; suggestive: number; photo: number };

export async function scanVisualSafety(frame: Buffer): Promise<VisualSafety> {
  const { ort, model } = await load();
  const size = 256;
  const image = sharp(frame);
  const meta = await image.metadata();
  const w = meta.width || size, h = meta.height || size;
  const scale = size / Math.max(w, h);
  const nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale));
  const left = Math.floor((size - nw) / 2), top = Math.floor((size - nh) / 2);
  const resized = await image.resize(nw, nh, { kernel: "cubic" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const data = await sharp({ create: { width: size, height: size, channels: 3, background: { r: 128, g: 128, b: 128 } } })
    .composite([{ input: resized, raw: { width: nw, height: nh, channels: 3 }, left, top }])
    .removeAlpha().raw().toBuffer();
  const pixels = new Float32Array(3 * size * size);
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) pixels[c * size * size + i] = (data[i * 3 + c] / 255 - 0.5) / 0.5;
  }
  const result = await model.run({ pixels: new ort.Tensor("float32", pixels, [1, 3, size, size]) });
  const p = result.probs.data as Float32Array;
  return { sexual: p[0], gore: p[1], suggestive: p[2], photo: p[3] };
}

export function isGraphicImage(s: VisualSafety): boolean {
  // Be stricter with realistic photos and allow ordinary cartoon game action.
  return s.photo >= 0.5 ? s.gore >= 0.45 : s.gore >= 0.87;
}
