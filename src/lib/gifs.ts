export type GifItem = {
  id: string;
  title: string;
  preview: string;
  url: string;
  source: "klipy" | "giphy" | "sample";
};

const SAMPLE: GifItem[] = [
  { id: "sample-wave", title: "Sample wave", preview: "/sample-gifs/wave.gif", url: "/sample-gifs/wave.gif", source: "sample" },
  { id: "sample-spark", title: "Sample spark", preview: "/sample-gifs/spark.gif", url: "/sample-gifs/spark.gif", source: "sample" },
  { id: "sample-star", title: "Sample star", preview: "/sample-gifs/star.gif", url: "/sample-gifs/star.gif", source: "sample" },
];

function pickKlipyUrl(file: Record<string, Record<string, { url?: string }>> | undefined, fmt: string): string {
  if (!file) return "";
  for (const tier of ["sm", "md", "hd", "xs"]) {
    const url = file[tier]?.[fmt]?.url;
    if (url) return url;
  }
  return "";
}

export function gifProvider(): "klipy" | "giphy" | "sample" {
  if (process.env.KLIPY_API_KEY?.trim()) return "klipy";
  if (process.env.GIPHY_API_KEY?.trim()) return "giphy";
  return "sample";
}

async function fetchKlipy(q: string, customerId: string): Promise<GifItem[]> {
  const key = process.env.KLIPY_API_KEY!.trim();
  const path = q
    ? `gifs/search?q=${encodeURIComponent(q)}&per_page=24&page=1&customer_id=${encodeURIComponent(customerId)}&content_filter=high&format_filter=gif,webp`
    : `gifs/trending?per_page=24&page=1&customer_id=${encodeURIComponent(customerId)}&content_filter=high&format_filter=gif,webp`;
  const response = await fetch(`https://api.klipy.com/api/v1/${encodeURIComponent(key)}/${path}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`KLIPY HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: { data?: { id?: string | number; title?: string; file?: Record<string, Record<string, { url?: string }>> }[] };
  };
  return (body.data?.data ?? []).flatMap((item) => {
    const url = pickKlipyUrl(item.file, "gif") || pickKlipyUrl(item.file, "webp");
    const preview = pickKlipyUrl(item.file, "gif") || url;
    if (!url) return [];
    return [{ id: String(item.id ?? url), title: item.title || "GIF", preview, url, source: "klipy" as const }];
  });
}

async function fetchGiphy(q: string): Promise<GifItem[]> {
  const key = process.env.GIPHY_API_KEY!.trim();
  const endpoint = q
    ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&limit=24&rating=pg`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(key)}&limit=24&rating=pg`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`GIPHY HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: { id: string; title: string; images?: { fixed_width?: { url?: string }; downsized?: { url?: string } } }[];
  };
  return (body.data ?? []).flatMap((item) => {
    const url = item.images?.downsized?.url || item.images?.fixed_width?.url || "";
    if (!url) return [];
    return [{ id: item.id, title: item.title || "GIF", preview: item.images?.fixed_width?.url || url, url, source: "giphy" as const }];
  });
}

export async function searchGifs(query: string, customerId: string): Promise<{ provider: string; note: string; items: GifItem[] }> {
  const q = query.trim().slice(0, 80);
  if (process.env.KLIPY_API_KEY?.trim()) {
    try {
      const items = await fetchKlipy(q, customerId);
      return { provider: "klipy", note: "GIFs powered by KLIPY.", items };
    } catch {
      // Fall through to GIPHY if configured, else sample GIFs
    }
  }
  if (process.env.GIPHY_API_KEY?.trim()) {
    try {
      const items = await fetchGiphy(q);
      return { provider: "giphy", note: "GIFs powered by GIPHY.", items };
    } catch {
      // Fall through to sample GIFs
    }
  }
  const items = SAMPLE.filter((item) => !q || item.title.toLowerCase().includes(q.toLowerCase()) || q.length < 2);
  return {
    provider: "sample",
    note: "Showing sample GIFs. Set KLIPY_API_KEY (or GIPHY_API_KEY) for live GIF search.",
    items: items.length ? items : SAMPLE,
  };
}

export function allowedGifUrl(url: string): boolean {
  if (url.startsWith("/sample-gifs/") && !url.includes("..")) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return (
      parsed.hostname.endsWith(".klipy.com") ||
      parsed.hostname === "static.klipy.com" ||
      parsed.hostname.endsWith(".klipy.co") ||
      parsed.hostname.endsWith(".giphy.com") ||
      parsed.hostname === "media.giphy.com" ||
      parsed.hostname === "i.giphy.com"
    );
  } catch {
    return false;
  }
}
