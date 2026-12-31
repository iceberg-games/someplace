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
];

export const DEFAULT_THEME = CURATED_STYLES[0];

export const DEFAULT_SECTIONS = [
  { id: "ticker", label: "Moving text", visible: true },
  { id: "bio", label: "Bio", visible: true },
  { id: "song", label: "Profile song", visible: true },
  { id: "friends", label: "Top friends", visible: true },
  { id: "posts", label: "Posts", visible: true },
];

export function fontStack(id: string): string {
  return FONT_CHOICES.find((f) => f.id === id)?.stack ?? FONT_CHOICES[0].stack;
}

export function normalizeHex(input: string, fallback: string): string {
  const value = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
  }
  return fallback;
}

function channel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
}

function luminance(hex: string): number {
  const rgb = [0, 1, 2].map((i) => {
    const c = channel(hex, i);
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function readableOn(background: string, preferred: string): string {
  if (contrastRatio(background, preferred) >= 4.5) return preferred;
  return contrastRatio(background, "#f7f3ea") >= contrastRatio(background, "#16121f") ? "#f7f3ea" : "#16121f";
}

export function sanitizeTheme(input: Partial<Theme> | null | undefined): Theme {
  const base = DEFAULT_THEME;
  const theme: Theme = {
    id: typeof input?.id === "string" && input.id ? input.id.slice(0, 40) : "custom",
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

export function themeCss(theme: Theme): Record<string, string> {
  const safe = sanitizeTheme(theme);
  return {
    "--bg": safe.background,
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
