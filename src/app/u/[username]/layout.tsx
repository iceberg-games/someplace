import type { Metadata } from "next";
import { sql } from "@/lib/db";
import { APP_NAME } from "@/lib/brand";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const rows = await sql<{ display_name: string; bio: string; avatar_media_id: string | null; banner_media_id: string | null }>(
    `select u.display_name, u.bio, p.avatar_media_id, p.banner_media_id
     from users u left join profiles p on p.user_id = u.id
     where u.username = $1 and u.is_banned = false`,
    [username.toLowerCase()],
  );
  const user = rows[0];
  if (!user) {
    return { title: `@${username} · ${APP_NAME}` };
  }
  const title = `${user.display_name} (@${username}) · ${APP_NAME}`;
  const description = user.bio?.trim() || `Check out ${user.display_name}'s custom profile on ${APP_NAME}.`;
  const image = user.banner_media_id
    ? `/api/media/${user.banner_media_id}`
    : user.avatar_media_id
      ? `/api/media/${user.avatar_media_id}`
      : "/og.jpg";
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: image }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
