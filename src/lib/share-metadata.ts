import type { Metadata } from "next";
import { APP_DESCRIPTION, APP_NAME } from "./brand";
import { sql } from "./db";
import { canViewMedia } from "./store";

export function publicSiteUrl(): string {
  const configured = process.env.PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railway) return `https://${railway.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  return "https://someplace-production-35681a08.up.railway.app";
}

export function absoluteUrl(value: string): string {
  try {
    const url = new URL(value, `${publicSiteUrl()}/`);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // Use the default image for invalid URLs.
  }
  return `${publicSiteUrl()}/og.jpg`;
}

export function shareMetadata(title: string, description: string, image: string, path?: string, mime?: string): Metadata {
  const imageUrl = absoluteUrl(image || "/og.jpg");
  const isDefault = image === "/og.jpg";
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: APP_NAME,
      type: "website",
      ...(path ? { url: absoluteUrl(path) } : {}),
      images: [isDefault
        ? { url: imageUrl, width: 1200, height: 630, type: "image/jpeg" }
        : { url: imageUrl, ...(mime ? { type: mime } : {}) }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

type SharedPost = {
  id: string;
  title: string | null;
  body: string | null;
  thumbnail_media_id: string | null;
  gif_preview: string | null;
  gif_url: string | null;
  repost_of: string | null;
  username: string;
};

async function loadPublicPost(id: string): Promise<SharedPost | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const rows = await sql<SharedPost>(
    `select p.id, p.title, p.body, p.thumbnail_media_id, p.gif_preview, p.gif_url, p.repost_of, u.username
     from posts p join users u on u.id = p.author_id
     where p.id = $1 and p.status = 'published' and u.is_banned = false`,
    [id],
  );
  return rows[0] ?? null;
}

export async function publicImage(id: string | null): Promise<{ url: string; mime: string } | null> {
  if (!id || !(await canViewMedia(id, null, false))) return null;
  const rows = await sql<{ mime: string }>("select mime from media where id = $1", [id]);
  const mime = rows[0]?.mime;
  if (!mime || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime)) return null;
  return { url: `/api/media/${id}`, mime };
}

function clip(text: string, max: number): string {
  const chars = Array.from(text.replace(/\s+/g, " ").trim());
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}…` : chars.join("");
}

export async function postShareMetadata(id: string, section: "post" | "watch"): Promise<Metadata> {
  const fallback = () => shareMetadata(APP_NAME, APP_DESCRIPTION, "/og.jpg");
  try {
    const post = await loadPublicPost(id);
    if (!post) return fallback();
    const original = post.repost_of ? await loadPublicPost(post.repost_of) : null;
    if (post.repost_of && !original) return fallback();
    const content = original ?? post;
    const media = await sql<{ id: string; kind: string; mime: string }>(
      `select m.id, m.kind, m.mime from post_media pm
       join media m on m.id = pm.media_id
       where pm.post_id = $1 order by pm.position`,
      [content.id],
    );
    for (const item of media) {
      if (!(await canViewMedia(item.id, null, false))) return fallback();
    }
    let image = await publicImage(content.thumbnail_media_id);
    if (!image) {
      for (const item of media) {
        if (item.kind === "image") {
          image = await publicImage(item.id);
          if (image) break;
        }
      }
    }
    if (!image) {
      const gif = content.gif_preview || content.gif_url;
      if (gif && (/^https:\/\//i.test(gif) || /^\/(?!\/)/.test(gif))) image = { url: gif, mime: "" };
    }

    const body = (post.body?.trim() || content.body?.trim() || "");
    const kind = media[0]?.kind;
    const noun = kind === "video" ? "Video" : kind === "image" ? "Photo" : kind === "audio" ? "Audio" : kind === "model" ? "3D model" : "Post";
    const heading = content.title?.trim() || clip(body, 80) || `${noun} by @${content.username}`;
    const title = `${heading} · ${APP_NAME}`;
    const description = body ? `@${post.username}: ${clip(body, 160)}` : `${noun} by @${content.username} on ${APP_NAME}`;
    return shareMetadata(title, description, image?.url || "/og.jpg", `/${section}/${post.id}`, image?.mime || undefined);
  } catch (error) {
    console.error("Could not build post preview", error instanceof Error ? error.message : "unknown error");
    return fallback();
  }
}
