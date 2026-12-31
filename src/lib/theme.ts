export type CardStyle = "solid" | "glass" | "outline" | "elevated";
export type BgPattern = "none" | "dots" | "grid" | "stripes" | "stars" | "animated-gradient";
export type CursorEffect = "none" | "sparkles" | "stars" | "hearts" | "pixels";
export type TickerEffect = "scroll" | "bounce" | "glow" | "wave";
export type TickerDirection = "left" | "right";

export type ProfileCustomization = {
  cardStyle: CardStyle;
  bgPattern: BgPattern;
  bgGradient: boolean;
  bgGradientTo: string;
  bgGradientAngle: number;
  cursorEffect: CursorEffect;
  tickerEffect: TickerEffect;
  tickerDirection: TickerDirection;
};

export const DEFAULT_CUSTOMIZATION: ProfileCustomization = {
  cardStyle: "solid",
  bgPattern: "none",
  bgGradient: false,
  bgGradientTo: "#241838",
  bgGradientAngle: 135,
  cursorEffect: "none",
  tickerEffect: "scroll",
  tickerDirection: "left",
};

export const PROFILE_BADGES = [
  { id: "star", emoji: "⭐", label: "Star" },
  { id: "gamer", emoji: "🎮", label: "Gamer" },
  { id: "artist", emoji: "🎨", label: "Artist" },
  { id: "music", emoji: "🎵", label: "Music" },
  { id: "3d", emoji: "🧊", label: "3D Maker" },
  { id: "creator", emoji: "🎬", label: "Creator" },
  { id: "vibe", emoji: "⚡", label: "Vibe" },
  { id: "night", emoji: "🌙", label: "Night Owl" },
  { id: "trend", emoji: "🔥", label: "Trendsetter" },
  { id: "retro", emoji: "👾", label: "Retro" },
  { id: "sparkle", emoji: "✨", label: "Sparkle" },
  { id: "music_prod", emoji: "🎧", label: "Beats" },
] as const;

export const FRIEND_STICKERS = [
  "⭐", "✨", "🔥", "💜", "🎮", "🎨", "🎵", "👾", "🌈", "⚡", "🦋", "🍀", "👑", "🚀", "🧊", "🎉",
] as const;

export const REACTION_EMOJIS = ["🔥", "✨", "😂", "😮", "👏", "❤️"] as const;

export type Theme = {
  id: string;
  name: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  button: string;
  buttonText: string;
  border: string;
  fontUi: string;
  fontDisplay: string;
  radius: number;
  density: "comfortable" | "compact";
};

export const FONT_CHOICES = [
  { id: "outfit", label: "Outfit", stack: 'var(--font-outfit), "Avenir Next", sans-serif' },
  { id: "fraunces", label: "Fraunces", stack: "var(--font-fraunces), Georgia, serif" },
  { id: "literata", label: "Literata", stack: "var(--font-literata), Georgia, serif" },
  { id: "plex", label: "IBM Plex Mono", stack: "var(--font-plex), ui-monospace, monospace" },
  { id: "pixel", label: "Pixel", stack: "var(--font-pixel), ui-monospace, monospace" },
  { id: "system", label: "Clean Sans", stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { id: "rounded", label: "Rounded", stack: '"Avenir Next Rounded", "SF Pro Rounded", var(--font-outfit), sans-serif' },
] as const;

export const CURATED_STYLES: Theme[] = [
  {
    id: "midnight",
    name: "Midnight",
    background: "#12101c",
    surface: "#1c1830",
    text: "#f4efe6",
    muted: "#b7b0c4",
    accent: "#e0b15a",
    button: "#e0b15a",
    buttonText: "#1a1420",
    border: "#342e4a",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 18,
    density: "comfortable",
  },
  {
    id: "paper",
    name: "Paper",
    background: "#fff8ec",
    surface: "#fffdf8",
    text: "#1c1730",
    muted: "#5e5870",
    accent: "#8a4b12",
    button: "#1c1730",
    buttonText: "#fff8ec",
    border: "#e4d8c4",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 16,
    density: "comfortable",
  },
  {
    id: "harbor",
    name: "Harbor",
    background: "#102026",
    surface: "#173038",
    text: "#eef6f4",
    muted: "#a9c2c0",
    accent: "#7dcdc0",
    button: "#7dcdc0",
    buttonText: "#102026",
    border: "#2a4a52",
    fontUi: "outfit",
    fontDisplay: "literata",
    radius: 14,
    density: "comfortable",
  },
  {
    id: "grove",
    name: "Grove",
    background: "#141c16",
    surface: "#1d2a22",
    text: "#f3f0e6",
    muted: "#b7c2b4",
    accent: "#c6d48a",
    button: "#c6d48a",
    buttonText: "#172016",
    border: "#314338",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 20,
    density: "comfortable",
  },
  {
    id: "dusk",
    name: "Dusk",
    background: "#1c1420",
    surface: "#2a1d30",
    text: "#f7efe8",
    muted: "#cbb8c4",
    accent: "#e7a0b0",
    button: "#e7a0b0",
    buttonText: "#241820",
    border: "#463448",
    fontUi: "literata",
    fontDisplay: "fraunces",
    radius: 22,
    density: "comfortable",
  },
  {
    id: "neon-arcade",
    name: "Neon Arcade",
    background: "#0b0918",
    surface: "#151130",
    text: "#f2f5ff",
    muted: "#9da8d4",
    accent: "#4df2ff",
    button: "#ff4fd8",
    buttonText: "#0b0918",
    border: "#352a66",
    fontUi: "plex",
    fontDisplay: "pixel",
    radius: 10,
    density: "compact",
  },
  {
    id: "velvet-rose",
    name: "Velvet Rose",
    background: "#1f0f18",
    surface: "#301726",
    text: "#fff2f6",
    muted: "#d9b0c2",
    accent: "#ff85b3",
    button: "#ff85b3",
    buttonText: "#1f0f18",
    border: "#542a43",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 24,
    density: "comfortable",
  },
  {
    id: "cyber-mint",
    name: "Cyber Mint",
    background: "#091716",
    surface: "#102826",
    text: "#ebfffc",
    muted: "#8ec4bc",
    accent: "#3cf5c8",
    button: "#3cf5c8",
    buttonText: "#071a17",
    border: "#1f4a45",
    fontUi: "plex",
    fontDisplay: "outfit",
    radius: 14,
    density: "comfortable",
  },
  {
    id: "sunset-gold",
    name: "Sunset Gold",
    background: "#1e130c",
    surface: "#2e1d12",
    text: "#fff5e8",
    muted: "#d6b59a",
    accent: "#ff9e44",
    button: "#ff9e44",
    buttonText: "#1e130c",
    border: "#523522",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 18,
    density: "comfortable",
  },
  {
    id: "cloud-pop",
    name: "Cloud Pop",
    background: "#eef4ff",
    surface: "#ffffff",
    text: "#182038",
    muted: "#58668a",
    accent: "#4f6bff",
    button: "#4f6bff",
    buttonText: "#ffffff",
    border: "#cfdcf5",
    fontUi: "rounded",
    fontDisplay: "outfit",
    radius: 24,
    density: "comfortable",
  },
];

export const DEFAULT_THEME = CURATED_STYLES[0];

export const DEFAULT_SECTIONS = [
  { id: "ticker", label: "Moving text", visible: true },
  { id: "bio", label: "Bio", visible: true },
  { id: "song", label: "Profile song", visible: true },
  { id: "friends", label: "Top friends", visible: true },
  { id: "wall", label: "Friend stickers & wall", visible: true },
  { id: "posts", label: "Posts", visible: true },
];

export function fontStack(id: string): string {
  return FONT_CHOICES.find((f) => f.id === id)?.stack ?? FONT_CHOICES[0].stack;
}

function normalizeHex(value: string, fallback: string): string {
  const clean = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean.toLowerCase() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export function readableOn(bg: string, preferred: string): string {
  if (contrastRatio(bg, preferred) >= 4.5) return preferred;
  return contrastRatio(bg, "#f6f4ef") >= contrastRatio(bg, "#14121d") ? "#f6f4ef" : "#14121d";
}

export function sanitizeTheme(input: Partial<Theme> | null | undefined): Theme {
  const base = DEFAULT_THEME;
  const theme: Theme = {
    id: typeof input?.id === "string" && input.id.trim() ? input.id.trim().slice(0, 32) : "custom",
    name: typeof input?.name === "string" && input.name.trim() ? input.name.trim().slice(0, 40) : "Custom",
    background: normalizeHex(String(input?.background ?? ""), base.background),
    surface: normalizeHex(String(input?.surface ?? ""), base.surface),
    text: normalizeHex(String(input?.text ?? ""), base.text),
    muted: normalizeHex(String(input?.muted ?? ""), base.muted),
    accent: normalizeHex(String(input?.accent ?? ""), base.accent),
    button: normalizeHex(String(input?.button ?? ""), base.button),
    buttonText: normalizeHex(String(input?.buttonText ?? ""), base.buttonText),
    border: normalizeHex(String(input?.border ?? ""), base.border),
    fontUi: FONT_CHOICES.some((f) => f.id === input?.fontUi) ? String(input?.fontUi) : base.fontUi,
    fontDisplay: FONT_CHOICES.some((f) => f.id === input?.fontDisplay) ? String(input?.fontDisplay) : base.fontDisplay,
    radius: Math.min(28, Math.max(4, Number(input?.radius ?? base.radius) || base.radius)),
    density: input?.density === "compact" ? "compact" : "comfortable",
  };
  theme.text = readableOn(theme.background, theme.text);
  theme.muted = contrastRatio(theme.background, theme.muted) >= 3 ? theme.muted : theme.text;
  theme.buttonText = readableOn(theme.button, theme.buttonText);
  if (contrastRatio(theme.surface, theme.text) < 4.5) theme.text = readableOn(theme.surface, theme.text);
  return theme;
}

export function sanitizeCustomization(input: Partial<ProfileCustomization> | null | undefined): ProfileCustomization {
  const cardStyles: CardStyle[] = ["solid", "glass", "outline", "elevated"];
  const patterns: BgPattern[] = ["none", "dots", "grid", "stripes", "stars", "animated-gradient"];
  const cursors: CursorEffect[] = ["none", "sparkles", "stars", "hearts", "pixels"];
  const tickerEffects: TickerEffect[] = ["scroll", "bounce", "glow", "wave"];
  return {
    cardStyle: cardStyles.includes(input?.cardStyle as CardStyle) ? (input!.cardStyle as CardStyle) : "solid",
    bgPattern: patterns.includes(input?.bgPattern as BgPattern) ? (input!.bgPattern as BgPattern) : "none",
    bgGradient: Boolean(input?.bgGradient),
    bgGradientTo: normalizeHex(String(input?.bgGradientTo ?? ""), DEFAULT_CUSTOMIZATION.bgGradientTo),
    bgGradientAngle: Math.min(360, Math.max(0, Number(input?.bgGradientAngle ?? 135) || 135)),
    cursorEffect: cursors.includes(input?.cursorEffect as CursorEffect) ? (input!.cursorEffect as CursorEffect) : "none",
    tickerEffect: tickerEffects.includes(input?.tickerEffect as TickerEffect) ? (input!.tickerEffect as TickerEffect) : "scroll",
    tickerDirection: input?.tickerDirection === "right" ? "right" : "left",
  };
}

export function themeCss(theme: Theme, custom?: Partial<ProfileCustomization> | null): Record<string, string> {
  const safe = sanitizeTheme(theme);
  const c = sanitizeCustomization(custom);
  return {
    "--bg": safe.background,
    "--bg-to": c.bgGradient ? c.bgGradientTo : safe.background,
    "--bg-angle": `${c.bgGradientAngle}deg`,
    "--surface": safe.surface,
    "--text": safe.text,
    "--muted": safe.muted,
    "--accent": safe.accent,
    "--button": safe.button,
    "--button-text": safe.buttonText,
    "--border": safe.border,
    "--radius": `${safe.radius}px`,
    "--font-ui": fontStack(safe.fontUi),
    "--font-display": fontStack(safe.fontDisplay),
    "--space": safe.density === "compact" ? "10px" : "16px",
  };
}
