import { sql } from "./db";
import { DEFAULT_SECTIONS, DEFAULT_THEME, sanitizeTheme, type Theme } from "./theme";

export type PublicMedia = {
  id: string;
  kind: string;
  mime: string;
  filename: string;
  allowDownload: boolean;
  byteSize: number;
};

export type PublicPost = {
  id: string;
  body: string;
  status: string;
  blockMessage: string | null;
  isSample: boolean;
  createdAt: string;
  gifUrl: string | null;
  gifPreview: string | null;
  gifSource: string | null;
  declaredOriginal: boolean;
  declaredRights: boolean;
  author: { id: string; username: string; displayName: string; isSample: boolean; avatarId: string | null };
  media: PublicMedia[];
  likeCount: number;
  commentCount: number;
  liked: boolean;
  repostOf: string | null;
  repostAuthor: string | null;
};

function mediaUrlSafe(row: {
  id: string;
  kind: string;
  mime: string;
  filename: string;
  allow_download: boolean;
  byte_size: number;
}): PublicMedia {
  return {
    id: row.id,
    kind: row.kind,
    mime: row.mime,
    filename: row.filename,
    allowDownload: row.allow_download,
    byteSize: row.byte_size,
  };
}

export async function ensureProfile(userId: string): Promise<void> {
  await sql(
    `insert into profiles (user_id, theme, sections, top_friend_ids)
     values ($1, $2::jsonb, $3::jsonb, '[]'::jsonb)
     on conflict (user_id) do nothing`,
    [userId, JSON.stringify(DEFAULT_THEME), JSON.stringify(DEFAULT_SECTIONS)],
  );
}

export async function getProfile(username: string, viewerId: string | null) {
  const users = await sql<{
    id: string;
    username: string;
    display_name: string;
    bio: string;
    is_sample: boolean;
    created_at: string;
  }>("select id, username, display_name, bio, is_sample, created_at from users where username = $1", [username]);
  const user = users[0];
  if (!user) return null;
  await ensureProfile(user.id);
  const profiles = await sql<{
    avatar_media_id: string | null;
    banner_media_id: string | null;
    song_media_id: string | null;
    ticker_text: string;
    ticker_speed: number;
    ticker_color: string;
    ticker_font: string;
    theme: Theme;
    saved_styles: Theme[];
    apply_theme_to_app: boolean;
    sections: { id: string; label: string; visible: boolean }[];
    top_friend_ids: string[];
    layout: string;
  }>("select * from profiles where user_id = $1", [user.id]);
  const profile = profiles[0];
  const friendIds = Array.isArray(profile.top_friend_ids) ? profile.top_friend_ids : [];
  const friends = friendIds.length
    ? await sql<{ id: string; username: string; display_name: string; avatar_media_id: string | null }>(
        `select u.id, u.username, u.display_name, p.avatar_media_id
         from users u left join profiles p on p.user_id = u.id
         where u.id = any($1::uuid[])`,
        [friendIds],
      )
    : [];
  const followerCount = await sql<{ n: string }>("select count(*)::text as n from follows where followee_id = $1", [user.id]);
  const followingCount = await sql<{ n: string }>("select count(*)::text as n from follows where follower_id = $1", [user.id]);
  let following = false;
  let blocked = false;
  if (viewerId) {
    const row = await sql("select 1 from follows where follower_id = $1 and followee_id = $2", [viewerId, user.id]);
    following = row.length > 0;
    if (viewerId !== user.id) {
      const block = await sql("select 1 from blocks where blocker_id = $1 and blocked_id = $2", [viewerId, user.id]);
      blocked = block.length > 0;
    }
  }
  const posts = blocked ? [] : await listPosts({ profileId: user.id, viewerId, includeHidden: viewerId === user.id });
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    bio: user.bio,
    isSample: user.is_sample,
    blocked,
    createdAt: user.created_at,
    avatarId: profile.avatar_media_id,
    bannerId: profile.banner_media_id,
    songId: profile.song_media_id,
    tickerText: profile.ticker_text,
    tickerSpeed: profile.ticker_speed,
    tickerColor: profile.ticker_color,
    tickerFont: profile.ticker_font,
    theme: sanitizeTheme(profile.theme),
    savedStyles: Array.isArray(profile.saved_styles) ? profile.saved_styles.map((item) => sanitizeTheme(item)) : [],
    applyThemeToApp: profile.apply_theme_to_app,
    sections: Array.isArray(profile.sections) ? profile.sections : DEFAULT_SECTIONS,
    topFriends: friendIds
      .map((id) => friends.find((friend) => friend.id === id))
      .filter(Boolean)
      .map((friend) => ({
        id: friend!.id,
        username: friend!.username,
        displayName: friend!.display_name,
        avatarId: friend!.avatar_media_id,
      })),
    layout: profile.layout,
    followerCount: Number(followerCount[0]?.n ?? 0),
    followingCount: Number(followingCount[0]?.n ?? 0),
    following,
    posts,
  };
}

export async function listPosts(opts: {
  viewerId: string | null;
  feedFor?: string;
  profileId?: string;
  discover?: boolean;
  includeHidden?: boolean;
  postId?: string;
}): Promise<PublicPost[]> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (opts.postId) {
    params.push(opts.postId);
    where.push(`p.id = $${params.length}`);
  } else if (opts.profileId) {
    params.push(opts.profileId);
    where.push(`p.author_id = $${params.length}`);
    if (!opts.includeHidden) where.push(`p.status = 'published'`);
  } else if (opts.feedFor) {
    params.push(opts.feedFor);
    where.push(`p.status = 'published' and (p.author_id = $${params.length} or p.author_id in (select followee_id from follows where follower_id = $${params.length}))`);
  } else {
    where.push(`p.status = 'published'`);
  }
  where.push(`p.status <> 'removed'`);
  if (opts.viewerId && !opts.postId) {
    params.push(opts.viewerId);
    where.push(`not exists (select 1 from hidden_posts h where h.user_id = $${params.length} and h.post_id = p.id)`);
    where.push(`not exists (select 1 from blocks b where b.blocker_id = $${params.length} and b.blocked_id = p.author_id)`);
  }
  params.push(opts.viewerId);
  const viewerParam = `$${params.length}`;
  const rows = await sql<{
    id: string;
    body: string;
    status: string;
    block_message: string | null;
    is_sample: boolean;
    created_at: string;
    gif_url: string | null;
    gif_preview: string | null;
    gif_source: string | null;
    declared_original: boolean;
    declared_rights: boolean;
    repost_of: string | null;
    author_id: string;
    username: string;
    display_name: string;
    author_sample: boolean;
    avatar_media_id: string | null;
    like_count: string;
    comment_count: string;
    liked: boolean;
    repost_author: string | null;
  }>(
    `select p.id, p.body, p.status, p.block_message, p.is_sample, p.created_at, p.gif_url, p.gif_preview, p.gif_source,
            p.declared_original, p.declared_rights, p.repost_of,
            u.id as author_id, u.username, u.display_name, u.is_sample as author_sample, pr.avatar_media_id,
            (select count(*)::text from likes l where l.post_id = p.id) as like_count,
            (select count(*)::text from comments c where c.post_id = p.id) as comment_count,
            exists(select 1 from likes l where l.post_id = p.id and l.user_id = ${viewerParam}) as liked,
            (select u2.username from posts rp join users u2 on u2.id = rp.author_id where rp.id = p.repost_of) as repost_author
     from posts p
     join users u on u.id = p.author_id
     left join profiles pr on pr.user_id = u.id
     where ${where.join(" and ")}
     order by p.created_at desc
     limit 60`,
    params,
  );

  const posts: PublicPost[] = [];
  for (const row of rows) {
    const media = await sql<{
      id: string;
      kind: string;
      mime: string;
      filename: string;
      allow_download: boolean;
      byte_size: number;
    }>(
      `select m.id, m.kind, m.mime, m.filename, m.allow_download, m.byte_size
       from post_media pm join media m on m.id = pm.media_id
       where pm.post_id = $1 order by pm.position`,
      [row.id],
    );
    posts.push({
      id: row.id,
      body: row.body,
      status: row.status,
      blockMessage: row.block_message,
      isSample: row.is_sample,
      createdAt: row.created_at,
      gifUrl: row.gif_url,
      gifPreview: row.gif_preview,
      gifSource: row.gif_source,
      declaredOriginal: row.declared_original,
      declaredRights: row.declared_rights,
      author: {
        id: row.author_id,
        username: row.username,
        displayName: row.display_name,
        isSample: row.author_sample,
        avatarId: row.avatar_media_id,
      },
      media: media.map(mediaUrlSafe),
      likeCount: Number(row.like_count),
      commentCount: Number(row.comment_count),
      liked: Boolean(row.liked),
      repostOf: row.repost_of,
      repostAuthor: row.repost_author,
    });
  }
  return posts;
}

export async function canViewMedia(mediaId: string, viewerId: string | null, isAdmin: boolean): Promise<boolean> {
  const rows = await sql<{ owner_id: string; post_status: string | null }>(
    `select m.owner_id, p.status as post_status
     from media m
     left join post_media pm on pm.media_id = m.id
     left join posts p on p.id = pm.post_id
     where m.id = $1`,
    [mediaId],
  );
  if (!rows.length) return false;
  if (isAdmin) return true;
  if (viewerId && rows.some((row) => row.owner_id === viewerId)) return true;
  const flagged = await sql(
    "select 1 from moderation_items where media_id = $1 and status = 'open' limit 1",
    [mediaId],
  );
  if (flagged.length) return false;
  if (rows.every((row) => row.post_status == null)) {
    // Profile media: avatar, banner, song.
    return true;
  }
  return rows.some((row) => row.post_status === "published");
}

export async function uploadRoom(userId: string, extraBytes: number): Promise<string | null> {
  const rows = await sql<{ bytes: string; recent: string }>(
    `select coalesce(sum(byte_size), 0)::text as bytes,
            count(*) filter (where created_at > now() - interval '1 hour')::text as recent
     from media where owner_id = $1`,
    [userId],
  );
  const used = Number(rows[0]?.bytes ?? 0);
  const recent = Number(rows[0]?.recent ?? 0);
  if (used + extraBytes > 200 * 1024 * 1024) return "You have reached the storage limit.";
  if (recent >= 40) return "Please wait a moment and try again.";
  return null;
}
