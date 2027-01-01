import { NEW_YEAR_ITEMS } from "./new-year";

export const APP_ICONS = [
  { id: "classic", name: "Classic rainbow" },
  { id: "dark", name: "Dark" },
  { id: "neon", name: "Neon" },
  { id: "gold", name: "Gold" },
  { id: "pastel", name: "Pastel" },
  { id: "crt", name: "Retro CRT" },
  { id: "mascot", name: "Mascot face" },
  { id: "snow", name: "Holiday snow" },
  { id: "inverted", name: "Inverted" },
  { id: "minimal", name: "Minimal" },
  { id: "sunset", name: "Synth sunset" },
  { id: "ocean", name: "Ocean" },
] as const;

export const LIMITED_APP_ICONS = NEW_YEAR_ITEMS.filter((i) => i.slot === "icon").map((i) => ({ id: i.id, name: i.name + " (" + i.label + ")" }));
export const ALL_APP_ICONS: { id: string; name: string }[] = [...APP_ICONS, ...LIMITED_APP_ICONS, { id: "birthday-2027-site", name: "Founder's Birthday 2027" }];

export const ICON_COOKIE = "someplace_app_icon";
export function isAppIcon(value: unknown): value is string {
  return typeof value === "string" && ALL_APP_ICONS.some((i) => i.id === value);
}
export function iconAsset(id: string, size: 32 | 180 | 192 | 512): string {
  if (!isAppIcon(id) || id === "classic") {
    return size === 32 ? "/favicon-32.png" : size === 180 ? "/apple-touch-icon.png" : size === 512 ? "/icon-512.png" : "/icon-192.png";
  }
  return "/app-icons/" + id + "-" + size + ".png";
}

type Choice = readonly [string, string];
export const CHOICES = {
  trail: [["none","None"],["rainbow","Rainbow ribbon"],["comet","Glowing comet"],["bubbles","Bubbles"],["petals","Flower petals"],["lightning","Lightning"],["fire","Fireflies"]],
  loading: [["default","Default pixels"],["bounce","Bouncing dots"],["orbit","Orbiting star"],["bars","Equalizer bars"],["ring","Spinning ring"],["pulse","Heartbeat"],["none","Hidden"]],
  entrance: [["none","None"],["slide","Slide in"],["dissolve","Pixel dissolve"],["glitch","Glitch"]],
  scene: [["none","None"],["starfield","Starfield"],["rain","Rain"],["snow","Snow"],["aurora","Aurora"],["city","Pixel city"]],
  chatStyle: [["default","Default"],["rounded","Soft rounded"],["pixel","Pixel blocks"],["outline","Outline"],["glass","Glass"],["comic","Comic"]],
  sound: [["off","Off"],["chime","Chime"],["pop","Pop"],["arcade","Arcade"],["bell","Bell"],["droplet","Droplet"],["magic","Magic"]],
  font: [["default","Default fonts"],["pixel","Pixel + clean"],["editorial","Editorial serif"],["terminal","Terminal"],["soft","Soft and rounded"],["story","Storybook"],["minimal","Simple and clean"]],
  quality: [["original","Original quality"],["low","Data saver (360p)"],["very-low","Extra data saver (240p)"]],
} satisfies Record<string, readonly Choice[]>;

export const POST_BACKGROUNDS: { id: string; name: string; bg: string; text?: string }[] = [
  { id: "default", name: "Default", bg: "" },
  { id: "sunset", name: "Sunset", bg: "linear-gradient(135deg,#ffb86b,#f875aa,#a855c7)", text: "#180f22" },
  { id: "ocean", name: "Ocean", bg: "linear-gradient(135deg,#063b58,#087f8c)", text: "#ffffff" },
  { id: "galaxy", name: "Galaxy", bg: "radial-gradient(circle at 15% 20%,#ffffff 0 1px,transparent 2px),radial-gradient(circle at 75% 35%,#ffffff 0 1px,transparent 2px),linear-gradient(135deg,#17113d,#59217c,#162c60)", text: "#ffffff" },
  { id: "mint", name: "Mint", bg: "linear-gradient(135deg,#d4f5df,#a8e6cf)", text: "#16352b" },
  { id: "pink", name: "Y2K pink", bg: "linear-gradient(120deg,#ffd1f2 0%,#f9a8dd 35%,#e6d4ff 65%,#ffc4ed 100%)", text: "#3a123b" },
  { id: "vapor", name: "Vaporwave", bg: "linear-gradient(135deg,#4b1e78,#a8328e)", text: "#ffffff" },
  { id: "cottage", name: "Cottage", bg: "linear-gradient(135deg,#f4e8c8,#dce6bc)", text: "#302d20" },
  { id: "cyber", name: "Cyber grid", bg: "linear-gradient(#00e5ff18 1px,transparent 1px),linear-gradient(90deg,#ff00d418 1px,transparent 1px),#101027", text: "#f4f4ff" },
  { id: "paper", name: "Notebook", bg: "repeating-linear-gradient(0deg,#fffaf0 0 27px,#d9e4eb 27px 28px)", text: "#292722" },
  { id: "midnight", name: "Midnight", bg: "linear-gradient(135deg,#080808,#25212e)", text: "#f5f5f5" },
];

export const FONT_PAIRS: Record<string, { ui: string; display: string }> = {
  pixel: { ui: 'var(--font-outfit), sans-serif', display: 'var(--font-pixel), monospace' },
  editorial: { ui: 'var(--font-literata), Georgia, serif', display: 'var(--font-fraunces), Georgia, serif' },
  terminal: { ui: 'var(--font-plex), monospace', display: 'var(--font-plex), monospace' },
  soft: { ui: 'ui-rounded, "Hiragino Maru Gothic ProN", var(--font-outfit), sans-serif', display: 'ui-rounded, "Comic Sans MS", var(--font-outfit), sans-serif' },
  story: { ui: 'Georgia, serif', display: '"Comic Sans MS", var(--font-fraunces), cursive' },
  minimal: { ui: 'system-ui, -apple-system, sans-serif', display: 'system-ui, -apple-system, sans-serif' },
};

export type Personalization = {
  [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number][0]
} & {
  icon: string;
  aesthetic: string;
  applySceneEverywhere: boolean;
  tabTitle: string;
  tabEmoji: string;
  chatMine: string;
  chatTheirs: string;
  cardBackground: string;
  autoplayProfileSongs: boolean;
  showGameViolence: boolean;
  hideGameViolence: boolean;
};

export const DEFAULT_PERSONALIZATION: Personalization = {
  icon: "classic",
  aesthetic: "none",
  trail: "none",
  loading: "default",
  entrance: "none",
  scene: "none",
  applySceneEverywhere: false,
  tabTitle: "",
  tabEmoji: "",
  chatStyle: "default",
  chatMine: "",
  chatTheirs: "",
  sound: "off",
  font: "default",
  quality: "original",
  cardBackground: "default",
  autoplayProfileSongs: true,
  showGameViolence: false,
  hideGameViolence: false,
};

export type Palette = {
  name: string; emoji: string; bg: string; surface: string; text: string; muted: string;
  accent: string; buttonText: string; border: string; radius: string;
  settings: Partial<Personalization>;
};
export const AESTHETICS: Record<string, Palette> = {
  y2k: { name:"Y2K", emoji:"💿", bg:"#ffe6f5", surface:"#fff5fc", text:"#42143f", muted:"#76466f", accent:"#a71980", buttonText:"#ffffff", border:"#ed9ed3", radius:"24px",
    settings:{trail:"bubbles",loading:"orbit",entrance:"slide",scene:"none",font:"soft",chatStyle:"rounded",chatMine:"#ffb3e3",chatTheirs:"#d9ccff",cardBackground:"pink",sound:"pop"} },
  vaporwave: { name:"Vaporwave", emoji:"🌴", bg:"#2b1645", surface:"#392052", text:"#fff0fc", muted:"#d9bde5", accent:"#ff8de4", buttonText:"#2b1645", border:"#8c55b5", radius:"10px",
    settings:{trail:"rainbow",loading:"bars",entrance:"glitch",scene:"city",font:"terminal",chatStyle:"glass",chatMine:"#ff8de4",chatTheirs:"#7de8ee",cardBackground:"vapor",sound:"magic"} },
  cottagecore: { name:"Cottagecore", emoji:"🌷", bg:"#f3ead5", surface:"#fff9e9", text:"#393b29", muted:"#6c6b50", accent:"#527044", buttonText:"#ffffff", border:"#c8bd9c", radius:"16px",
    settings:{trail:"petals",loading:"pulse",entrance:"slide",scene:"rain",font:"editorial",chatStyle:"rounded",chatMine:"#c8d9ad",chatTheirs:"#f0dfb8",cardBackground:"cottage",sound:"bell"} },
  cyberpunk: { name:"Cyberpunk", emoji:"⚡", bg:"#0b0b1e", surface:"#15152e", text:"#f5f3ff", muted:"#b7b4d4", accent:"#00e5ff", buttonText:"#07131a", border:"#d52db8", radius:"3px",
    settings:{trail:"lightning",loading:"bars",entrance:"glitch",scene:"city",font:"pixel",chatStyle:"pixel",chatMine:"#00d5ed",chatTheirs:"#52175f",cardBackground:"cyber",sound:"arcade"} },
  minimal: { name:"Minimal", emoji:"◻️", bg:"#f5f5f3", surface:"#ffffff", text:"#181818", muted:"#5e5e5e", accent:"#222222", buttonText:"#ffffff", border:"#ddddda", radius:"8px",
    settings:{trail:"none",loading:"ring",entrance:"none",scene:"none",font:"minimal",chatStyle:"outline",chatMine:"#e8e8e8",chatTheirs:"#ffffff",cardBackground:"default",sound:"off"} },
};

export function sanitizePersonalization(input: unknown): Personalization {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...DEFAULT_PERSONALIZATION };
  for (const key of Object.keys(CHOICES) as (keyof typeof CHOICES)[]) {
    if ((CHOICES[key] as readonly Choice[]).some(([id]) => id === raw[key])) out[key] = raw[key];
  }
  if (isAppIcon(raw.icon) && raw.icon !== "birthday-2027-site") out.icon = raw.icon;
  if (typeof raw.aesthetic === "string" && Object.prototype.hasOwnProperty.call(AESTHETICS, raw.aesthetic)) out.aesthetic = raw.aesthetic;
  out.applySceneEverywhere = raw.applySceneEverywhere === true;
  out.autoplayProfileSongs = raw.autoplayProfileSongs !== false;
  out.showGameViolence = raw.showGameViolence === true;
  out.hideGameViolence = raw.hideGameViolence === true;
  const clean = (v: unknown, max: number) => typeof v === "string" ? Array.from(v.replace(/[\u0000-\u001f\u007f]/g, "")).slice(0,max).join("").trim() : "";
  out.tabTitle = clean(raw.tabTitle, 60);
  out.tabEmoji = clean(raw.tabEmoji, 12);
  for (const k of ["chatMine","chatTheirs"]) {
    if (typeof raw[k] === "string" && /^#[0-9a-f]{6}$/i.test(raw[k] as string)) out[k] = raw[k];
  }
  if (POST_BACKGROUNDS.some((b) => b.id === raw.cardBackground)) out.cardBackground = raw.cardBackground;
  return out as Personalization;
}

export function publicPersonalization(p: Personalization) {
  const { sound: _sound, quality: _quality, icon: _icon, applySceneEverywhere: _all, showGameViolence: _show, hideGameViolence: _hide, autoplayProfileSongs: _autoplay, ...visible } = p;
  return visible;
}
export type PublicPersonalization = ReturnType<typeof publicPersonalization>;

export function paletteVars(aesthetic: string): Record<string, string> {
  const p = AESTHETICS[aesthetic];
  if (!p) return {};
  return {
    "--bg":p.bg,"--bg-to":p.bg,"--surface":p.surface,"--text":p.text,"--muted":p.muted,
    "--accent":p.accent,"--button":p.accent,"--button-text":p.buttonText,"--border":p.border,"--radius":p.radius,
  };
}
export function readableText(hex: string): string {
  const n = parseInt(hex.slice(1),16);
  if (!Number.isFinite(n)) return "#ffffff";
  const r=(n>>16)&255,g=(n>>8)&255,b=n&255;
  return (0.299*r+0.587*g+0.114*b)>155 ? "#17131d" : "#ffffff";
}

export const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
