export const CATEGORIES = [
  "Gaming",
  "Memes",
  "Music",
  "Animation",
  "3D",
  "Art",
  "Comedy",
  "Vlogs",
  "Tech",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export function sanitizeCategory(input: string | null | undefined): Category {
  const raw = String(input ?? "").trim();
  const found = CATEGORIES.find((c) => c.toLowerCase() === raw.toLowerCase());
  return found ?? "Other";
}

export function parseTags(raw: string | string[] | null | undefined): string[] {
  const text = Array.isArray(raw) ? raw.join(" ") : String(raw ?? "");
  const parts = text
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#+/, "").toLowerCase().replace(/[^a-z0-9_-]/g, ""))
    .filter((t) => t.length >= 2 && t.length <= 24);
  return [...new Set(parts)].slice(0, 10);
}

export function extractHashtags(body: string): string[] {
  const matches = body.match(/#[a-zA-Z0-9_-]{2,24}/g) ?? [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))].slice(0, 10);
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec || sec <= 0) return "";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}
