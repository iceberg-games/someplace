
// Add another entry with createNewYearEvent(2028) to run the next yearly event.
// Previously claimed items remain available because old event entries are kept.
export type NewYearSlot = "avatar" | "frame" | "badge" | "banner" | "icon";
export type NewYearArt = "firework" | "confetti" | "hat" | "crown" | "clock" | "sparkler" | "frame" | "badge" | "banner-fireworks" | "banner-city" | "icon-fireworks" | "icon-gold";
export type NewYearItem = {
  id: string;
  year: number;
  slot: NewYearSlot;
  art: NewYearArt;
  name: string;
  label: string;
};
export type NewYearEvent = {
  fireworksEndsAt?: string;
  year: number;
  startsAt: string;
  endsAt: string;
  title: string;
  autoGrant: string[];
  colors: string[];
  items: NewYearItem[];
};

export function createNewYearEvent(year: number, options: Partial<Pick<NewYearEvent, "startsAt" | "endsAt" | "colors">> = {}): NewYearEvent {
  const definitions: [NewYearArt, NewYearSlot, string][] = [
    ["firework", "avatar", "Firework Burst"],
    ["confetti", "avatar", "Confetti Ring"],
    ["hat", "avatar", "Party Hat"],
    ["crown", "avatar", year + " Glowing Crown"],
    ["clock", "avatar", "Clock Strikes Midnight"],
    ["sparkler", "avatar", "Sparkler"],
    ["frame", "frame", (year - 1) + " → " + year + " Profile Frame"],
    ["badge", "badge", "New Year " + year + " Badge"],
    ["banner-fireworks", "banner", "Animated Fireworks Banner"],
    ["banner-city", "banner", "Animated " + year + " City Banner"],
    ["icon-fireworks", "icon", "Midnight Fireworks App Icon"],
    ["icon-gold", "icon", "Golden " + year + " App Icon"],
  ];
  return {
    year,
    startsAt: options.startsAt ?? year + "-01-01T00:00:00-04:00",
    endsAt: options.endsAt ?? year + "-01-08T00:00:00-04:00",
    title: "Happy New Year " + year,
    autoGrant: ["spof"],
    colors: options.colors ?? ["#ffd166", "#ff6eb4", "#6ee7ff", "#a78bfa", "#7bed9f"],
    items: definitions.map(([art, slot, name]) => ({
      id: "ny-" + year + "-" + art,
      year,
      slot,
      art,
      name,
      label: art === "frame" || slot === "banner" || slot === "icon" ? (year - 1) + " → " + year : art === "badge" ? "New Year " + year : "NY " + year,
    })),
  };
}

export const NEW_YEAR_EVENTS: Record<string, NewYearEvent> = {
  "2027": { ...createNewYearEvent(2027), fireworksEndsAt: "2027-01-01T08:15:00Z" },
};

export const NEW_YEAR_ITEMS: NewYearItem[] = Object.values(NEW_YEAR_EVENTS).flatMap((event) => event.items);

export function findNewYearItem(id: unknown): NewYearItem | undefined {
  return typeof id === "string" ? NEW_YEAR_ITEMS.find((item) => item.id === id) : undefined;
}

export function isNewYearActive(event: NewYearEvent, now: number = Date.now()): boolean {
  return now >= Date.parse(event.startsAt) && now < Date.parse(event.endsAt);
}

export function activeNewYearEvent(now: number = Date.now()): NewYearEvent | undefined {
  return Object.values(NEW_YEAR_EVENTS).find((event) => isNewYearActive(event, now));
}

export function activeNewYearFireworks(now: number = Date.now()): NewYearEvent | undefined {
  return Object.values(NEW_YEAR_EVENTS).find((e) => e.fireworksEndsAt && now >= Date.parse(e.startsAt) && now < Date.parse(e.fireworksEndsAt));
}

export function formatNewYearEnd(event: NewYearEvent): string {
  const d = new Date(Date.parse(event.endsAt) - 4 * 60 * 60 * 1000);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return months[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear() + " at midnight (UTC−4)";
}
