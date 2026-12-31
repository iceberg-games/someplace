import { readableOn, sanitizeTheme, type Theme } from "./theme";

type RGB = [number, number, number];

function dist(a: RGB, b: RGB): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function hex(rgb: RGB): string {
  return `#${rgb.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("")}`;
}

function medianCut(pixels: RGB[], depth: number): RGB[] {
  if (depth === 0 || pixels.length === 0) {
    if (!pixels.length) return [[18, 16, 28]];
    const sum = pixels.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]] as RGB, [0, 0, 0]);
    return [[sum[0] / pixels.length, sum[1] / pixels.length, sum[2] / pixels.length]];
  }
  const ranges = [0, 1, 2].map((channel) => {
    let min = 255;
    let max = 0;
    for (const pixel of pixels) {
      min = Math.min(min, pixel[channel]);
      max = Math.max(max, pixel[channel]);
    }
    return max - min;
  });
  const channel = ranges.indexOf(Math.max(...ranges));
  const sorted = [...pixels].sort((a, b) => a[channel] - b[channel]);
  const mid = Math.floor(sorted.length / 2) || 1;
  return [...medianCut(sorted.slice(0, mid), depth - 1), ...medianCut(sorted.slice(mid), depth - 1)];
}

function saturation(rgb: RGB): number {
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  return max === 0 ? 0 : (max - min) / max;
}

function light(rgb: RGB): number {
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

export async function paletteFromImage(file: File): Promise<Theme> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const size = 64;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that photo.");
  ctx.drawImage(bitmap, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  const pixels: RGB[] = [];
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue;
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  const swatches = medianCut(pixels, 3).sort((a, b) => light(a) - light(b));
  const dark = swatches[0];
  const bright = swatches[swatches.length - 1];
  const accent = [...swatches].sort((a, b) => saturation(b) - saturation(a))[0] ?? bright;
  const useDark = light(dark) < 0.35;
  const background = hex(useDark ? dark : bright);
  const surfaceRgb: RGB = useDark
    ? [dark[0] + 16, dark[1] + 16, dark[2] + 18]
    : [bright[0] - 10, bright[1] - 10, bright[2] - 8];
  const text = readableOn(background, useDark ? "#f4efe6" : "#1c1730");
  const button = hex(accent);
  return sanitizeTheme({
    id: "photo",
    name: "From a photo",
    background,
    surface: hex(surfaceRgb),
    text,
    muted: text,
    accent: button,
    button,
    buttonText: readableOn(button, "#1a1420"),
    border: hex(useDark ? [dark[0] + 36, dark[1] + 34, dark[2] + 40] : [180, 170, 156]),
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 18,
    density: "comfortable",
  });
}

export function kMeansNote(): string {
  return "Palette scan uses median cut in your browser. No AI service and no Grok Bot tokens.";
}
