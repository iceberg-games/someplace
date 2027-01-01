import { sanitizeAvatarOverlay, type AvatarOverlay } from './avatar-overlays';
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
  density: "comfortable" | "compact" | "spacious";
};

export type CardStyle = "solid" | "glass" | "outline" | "elevated";
export type BgPattern = "none" | "dots" | "grid" | "stripes" | "stars" | "animated-gradient";
export type CursorEffect = "none" | "sparkles" | "stars" | "hearts" | "pixels";
export type TickerEffect = "scroll" | "bounce" | "glow" | "wave";
export type AvatarFrame = "none" | "neon" | "rainbow" | "pixel" | "gold" | "cyber" | "holo" | "fire" | "owner";
export type NameEffect = "none" | "gradient" | "rainbow" | "sparkle" | "neon" | "glitch" | "fire";
export type ButtonStyle = "pill" | "rounded" | "sharp" | "retro" | "neon";
export type ColorMode = "dark" | "light" | "auto";
export type FontSize = "small" | "medium" | "large";
export type UiDensity = "compact" | "comfortable" | "spacious";

export type ProfileCustomization = {
  cardStyle: CardStyle;
  bgPattern: BgPattern;
  bgGradient: boolean;
  bgGradientTo: string;
  bgGradientAngle: number;
  cursorEffect: CursorEffect;
  tickerEffect: TickerEffect;
  tickerDirection: "left" | "right";
  avatarFrame: AvatarFrame;
  avatarOverlay: AvatarOverlay;
  nameEffect: NameEffect;
  borderWidth: number;
  glowIntensity: number;
  cardOpacity: number;
  cardBlur: number;
  shadowDepth: number;
  letterSpacing: number;
  buttonStyle: ButtonStyle;
  bgAnimSpeed: number;
  colorMode: ColorMode;
  fontSize: FontSize;
  uiDensity: UiDensity;
};

export type ProfileWidgets = {
  showClock: boolean;
  clockLabel: string;
  moodEmoji: string;
  moodText: string;
  nowPlaying: string;
  showCounters: boolean;
};

export const DEFAULT_WIDGETS: ProfileWidgets = {
  showClock: false,
  clockLabel: "Local time",
  moodEmoji: "✨",
  moodText: "",
  nowPlaying: "",
  showCounters: true,
};

export const DEFAULT_CUSTOMIZATION: ProfileCustomization = {
  cardStyle: "solid",
  bgPattern: "none",
  bgGradient: false,
  bgGradientTo: "#1f1638",
  bgGradientAngle: 135,
  cursorEffect: "none",
  tickerEffect: "scroll",
  tickerDirection: "left",
  avatarFrame: "none",
  avatarOverlay: "none",
  nameEffect: "none",
  borderWidth: 1,
  glowIntensity: 0,
  cardOpacity: 100,
  cardBlur: 0,
  shadowDepth: 0,
  letterSpacing: 0,
  buttonStyle: "pill",
  bgAnimSpeed: 12,
  colorMode: "dark",
  fontSize: "medium",
  uiDensity: "comfortable",
};

export const FONT_CHOICES: { id: string; label: string; stack: string }[] = [
  { id: "outfit", label: "Outfit (clean)", stack: 'var(--font-outfit), "Avenir Next", sans-serif' },
  { id: "fraunces", label: "Fraunces (editorial)", stack: 'var(--font-fraunces), Georgia, serif' },
  { id: "space", label: "Space Grotesk (bold)", stack: '"Space Grotesk", var(--font-outfit), system-ui, sans-serif' },
  { id: "pixel", label: "Pixel / Retro", stack: 'var(--font-pixel), "Courier New", monospace' },
  { id: "mono", label: "Monospace", stack: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  { id: "rounded", label: "Soft Rounded", stack: 'ui-rounded, "Hiragino Maru Gothic ProN", "Quicksand", sans-serif' },
  { id: "serif", label: "Classic Serif", stack: 'Georgia, "Times New Roman", serif' },
  { id: "hand", label: "Handwritten", stack: '"Comic Sans MS", "Chalkboard SE", cursive, sans-serif' },
];

export const PROFILE_BADGES: { id: string; label: string; emoji: string }[] = [
  { id: "creator", label: "Creator", emoji: "🎬" },
  { id: "gamer", label: "Gamer", emoji: "🎮" },
  { id: "artist", label: "Artist", emoji: "🎨" },
  { id: "music", label: "Music", emoji: "🎵" },
  { id: "3d", label: "3D Maker", emoji: "🧊" },
  { id: "pixel", label: "Pixel Fan", emoji: "👾" },
  { id: "chill", label: "Chill Vibes", emoji: "🌙" },
  { id: "builder", label: "Builder", emoji: "🛠️" },
  { id: "memes", label: "Meme Lord", emoji: "😂" },
  { id: "og", label: "OG", emoji: "⭐" },
  { id: "tester", label: "Official Tester", emoji: "🧪" },
  { id: "owner", label: "Owner", emoji: "👑" },
  { id: "founder", label: "Founder", emoji: "🌈" },
];

export const FRIEND_STICKERS = ["✨", "🌈", "🔥", "🎮", "🎵", "💖", "👾", "⭐", "🦋", "🍀", "⚡", "🪩", "🎨", "🧊", "👑", "🚀"];

export const REACTION_EMOJIS = ["🔥", "❤️", "😂", "👀", "⭐", "🎉", "💀", "🤯", "💯", "🎮", "🎵", "👾"];

export const STICKER_PACK = ["✨", "🌈", "🔥", "🎮", "🎵", "💖", "👾", "⭐", "🦋", "🍀", "⚡", "🪩", "🎨", "🧊", "👑", "🚀"];

export const CURATED_STYLES: Theme[] = [
  {
    id: "midnight-gold",
    name: "Midnight Gold",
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
    id: "warm-paper",
    name: "Warm Paper",
    background: "#f7f1e6",
    surface: "#fffaf0",
    text: "#1f1b16",
    muted: "#635a4e",
    accent: "#c2543e",
    button: "#c2543e",
    buttonText: "#fffaf0",
    border: "#dfd3c0",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 16,
    density: "comfortable",
  },
  {
    id: "forest-mint",
    name: "Forest Mint",
    background: "#0e1b18",
    surface: "#162a25",
    text: "#ebf7f2",
    muted: "#9ec2b6",
    accent: "#59d9a8",
    button: "#59d9a8",
    buttonText: "#0b1a15",
    border: "#26463e",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 20,
    density: "comfortable",
  },
  {
    id: "sunset-coral",
    name: "Sunset Coral",
    background: "#20131a",
    surface: "#2d1a24",
    text: "#fff2ed",
    muted: "#d2a8b5",
    accent: "#ff7e6b",
    button: "#ff7e6b",
    buttonText: "#230f17",
    border: "#4d2c3c",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 22,
    density: "comfortable",
  },
  {
    id: "lavender-milk",
    name: "Lavender Milk",
    background: "#f2effb",
    surface: "#ffffff",
    text: "#221a38",
    muted: "#655a85",
    accent: "#7b5ce6",
    button: "#7b5ce6",
    buttonText: "#ffffff",
    border: "#d8d0ef",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 24,
    density: "comfortable",
  },
  {
    id: "cyber-arcade",
    name: "Cyber Arcade",
    background: "#0b0818",
    surface: "#171130",
    text: "#f0f4ff",
    muted: "#a59ed4",
    accent: "#ff3eb5",
    button: "#00e5ff",
    buttonText: "#090714",
    border: "#3b2770",
    fontUi: "pixel",
    fontDisplay: "pixel",
    radius: 8,
    density: "compact",
  },
  {
    id: "peach-soda",
    name: "Peach Soda",
    background: "#fff4eb",
    surface: "#ffffff",
    text: "#2d1810",
    muted: "#875948",
    accent: "#ff6b4a",
    button: "#ff6b4a",
    buttonText: "#ffffff",
    border: "#f2cdb8",
    fontUi: "rounded",
    fontDisplay: "fraunces",
    radius: 24,
    density: "comfortable",
  },
  {
    id: "crimson-stage",
    name: "Crimson Stage",
    background: "#160a10",
    surface: "#24111b",
    text: "#fff0f4",
    muted: "#c79aa9",
    accent: "#ff3b6b",
    button: "#ff3b6b",
    buttonText: "#ffffff",
    border: "#482135",
    fontUi: "space",
    fontDisplay: "space",
    radius: 14,
    density: "comfortable",
  },
  {
    id: "matcha-cream",
    name: "Matcha Cream",
    background: "#f3f6eb",
    surface: "#ffffff",
    text: "#1e2918",
    muted: "#5f7053",
    accent: "#5e9e47",
    button: "#5e9e47",
    buttonText: "#ffffff",
    border: "#d4e0c5",
    fontUi: "rounded",
    fontDisplay: "fraunces",
    radius: 20,
    density: "comfortable",
  },
  {
    id: "indigo-ink",
    name: "Indigo Ink",
    background: "#0f1526",
    surface: "#18213b",
    text: "#edf2ff",
    muted: "#9fb0d9",
    accent: "#6ee7ff",
    button: "#6ee7ff",
    buttonText: "#0a1224",
    border: "#2a3860",
    fontUi: "outfit",
    fontDisplay: "fraunces",
    radius: 14,
    density: "compact",
  },
];

export const DEFAULT_THEME = CURATED_STYLES[0];

export type ProfileSection = { id: string; label: string; visible: boolean };

export const DEFAULT_SECTIONS: ProfileSection[] = [
  { id: "ticker", label: "Moving text", visible: true },
  { id: "widgets", label: "Status & Widgets", visible: true },
  { id: "trailer", label: "Channel Trailer", visible: true },
  { id: "featured", label: "Featured Video", visible: true },
  { id: "bio", label: "About", visible: true },
  { id: "song", label: "Music Player", visible: true },
  { id: "playlists", label: "Playlists", visible: true },
  { id: "community", label: "Community & Polls", visible: true },
  { id: "friends", label: "Top Friends", visible: true },
  { id: "wall", label: "Guestbook & Wall", visible: true },
  { id: "posts", label: "Videos & Posts", visible: true },
];

export function mergeSections(saved: unknown): ProfileSection[] {
  const validIds = new Set(DEFAULT_SECTIONS.map((s) => s.id));
  const out: ProfileSection[] = [];
  const seen = new Set<string>();
  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string") {
        const id = (item as { id: string }).id;
        if (validIds.has(id) && !seen.has(id)) {
          const def = DEFAULT_SECTIONS.find((s) => s.id === id)!;
          out.push({
            id,
            label: def.label,
            visible: (item as { visible?: unknown }).visible !== false,
          });
          seen.add(id);
        }
      }
    }
  }
  for (const def of DEFAULT_SECTIONS) {
    if (!seen.has(def.id)) out.push({ ...def });
  }
  return out;
}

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
  const density =
    input?.density === "compact" ? "compact" : input?.density === "spacious" ? "spacious" : "comfortable";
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
    radius: Math.min(28, Math.max(0, Number(input?.radius ?? base.radius) || base.radius)),
    density,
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
  const frames: AvatarFrame[] = ["none", "neon", "rainbow", "pixel", "gold", "cyber", "holo", "fire", "owner"];
  const nameEffects: NameEffect[] = ["none", "gradient", "rainbow", "sparkle", "neon", "glitch", "fire"];
  const buttonStyles: ButtonStyle[] = ["pill", "rounded", "sharp", "retro", "neon"];
  const colorModes: ColorMode[] = ["dark", "light", "auto"];
  const fontSizes: FontSize[] = ["small", "medium", "large"];
  const densities: UiDensity[] = ["compact", "comfortable", "spacious"];
  const clamp = (v: unknown, min: number, max: number, def: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  return {
    cardStyle: cardStyles.includes(input?.cardStyle as CardStyle) ? (input!.cardStyle as CardStyle) : "solid",
    bgPattern: patterns.includes(input?.bgPattern as BgPattern) ? (input!.bgPattern as BgPattern) : "none",
    bgGradient: Boolean(input?.bgGradient),
    bgGradientTo: normalizeHex(String(input?.bgGradientTo ?? ""), DEFAULT_CUSTOMIZATION.bgGradientTo),
    bgGradientAngle: clamp(input?.bgGradientAngle, 0, 360, 135),
    cursorEffect: cursors.includes(input?.cursorEffect as CursorEffect) ? (input!.cursorEffect as CursorEffect) : "none",
    tickerEffect: tickerEffects.includes(input?.tickerEffect as TickerEffect) ? (input!.tickerEffect as TickerEffect) : "scroll",
    tickerDirection: input?.tickerDirection === "right" ? "right" : "left",
    avatarOverlay: sanitizeAvatarOverlay(input?.avatarOverlay),
    avatarFrame: frames.includes(input?.avatarFrame as AvatarFrame) ? (input!.avatarFrame as AvatarFrame) : "none",
    nameEffect: nameEffects.includes(input?.nameEffect as NameEffect) ? (input!.nameEffect as NameEffect) : "none",
    borderWidth: clamp(input?.borderWidth, 1, 6, 1),
    glowIntensity: clamp(input?.glowIntensity, 0, 30, 0),
    cardOpacity: clamp(input?.cardOpacity, 40, 100, 100),
    cardBlur: clamp(input?.cardBlur, 0, 24, 0),
    shadowDepth: clamp(input?.shadowDepth, 0, 40, 0),
    letterSpacing: clamp(input?.letterSpacing, -1, 4, 0),
    buttonStyle: buttonStyles.includes(input?.buttonStyle as ButtonStyle) ? (input!.buttonStyle as ButtonStyle) : "pill",
    bgAnimSpeed: clamp(input?.bgAnimSpeed, 4, 24, 12),
    colorMode: colorModes.includes(input?.colorMode as ColorMode) ? (input!.colorMode as ColorMode) : "dark",
    fontSize: fontSizes.includes(input?.fontSize as FontSize) ? (input!.fontSize as FontSize) : "medium",
    uiDensity: densities.includes(input?.uiDensity as UiDensity) ? (input!.uiDensity as UiDensity) : "comfortable",
  };
}

export function sanitizeWidgets(input: Partial<ProfileWidgets> | null | undefined): ProfileWidgets {
  return {
    showClock: Boolean(input?.showClock),
    clockLabel: typeof input?.clockLabel === "string" ? input.clockLabel.trim().slice(0, 24) || "Local time" : "Local time",
    moodEmoji: typeof input?.moodEmoji === "string" ? input.moodEmoji.trim().slice(0, 8) || "✨" : "✨",
    moodText: typeof input?.moodText === "string" ? input.moodText.trim().slice(0, 60) : "",
    nowPlaying: typeof input?.nowPlaying === "string" ? input.nowPlaying.trim().slice(0, 80) : "",
    showCounters: input?.showCounters !== false,
  };
}

export function themeCss(theme: Theme, custom?: Partial<ProfileCustomization> | null): Record<string, string> {
  const safe = sanitizeTheme(theme);
  const c = sanitizeCustomization(custom);
  const space = c.uiDensity === "compact" ? "10px" : c.uiDensity === "spacious" ? "22px" : safe.density === "compact" ? "10px" : "16px";
  const fontSizePx = c.fontSize === "small" ? "14px" : c.fontSize === "large" ? "18px" : "16px";
  const btnRadius =
    c.buttonStyle === "sharp" ? "4px" :
    c.buttonStyle === "rounded" ? "12px" :
    c.buttonStyle === "retro" ? "4px" : "999px";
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
    "--space": space,
    "--font-size": fontSizePx,
    "--border-w": `${c.borderWidth}px`,
    "--glow": `${c.glowIntensity}px`,
    "--card-opacity": `${c.cardOpacity}%`,
    "--card-blur": `${c.cardBlur}px`,
    "--shadow-depth": `${c.shadowDepth}px`,
    "--letter-spacing": `${c.letterSpacing * 0.5}px`,
    "--btn-radius": btnRadius,
    "--bg-anim-speed": `${c.bgAnimSpeed}s`,
  };
}

export function encodeThemeCode(theme: Theme, custom?: Partial<ProfileCustomization> | null): string {
  const payload = JSON.stringify({ t: sanitizeTheme(theme), c: sanitizeCustomization(custom) });
  if (typeof window !== "undefined") {
    const bytes = new TextEncoder().encode(payload);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return "SP1:" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  return "SP1:" + Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeThemeCode(code: string): { theme: Theme; customization: ProfileCustomization } | null {
  try {
    const trimmed = code.trim();
    const raw = trimmed.startsWith("SP1:") ? trimmed.slice(4) : trimmed;
    let json: string;
    if (typeof window !== "undefined") {
      const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      json = new TextDecoder().decode(bytes);
    } else {
      json = Buffer.from(raw, "base64url").toString("utf8");
    }
    const parsed = JSON.parse(json) as { t?: Partial<Theme>; c?: Partial<ProfileCustomization> };
    if (!parsed || typeof parsed !== "object" || !parsed.t) return null;
    return {
      theme: sanitizeTheme(parsed.t),
      customization: sanitizeCustomization(parsed.c),
    };
  } catch {
    return null;
  }
}
