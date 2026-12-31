import { sql } from "./db";
import {
  DEFAULT_CUSTOMIZATION,
  DEFAULT_SECTIONS,
  DEFAULT_THEME,
  sanitizeCustomization,
  sanitizeTheme,
  type ProfileCustomization,
  type Theme,
} from "./theme";

export type PublicMedia = {
  id: string;
  kind: string;
  mime: string;
  filename: string;
  allowDownload: boolean;
  byteSize: number;
};

export type PostReaction = {
  emoji: string;
  count: number;
  reacted: boolean;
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
  reactions: PostReaction[];
  repostOf: string | null;
  repostAuthor: string | null;
};

export type FriendshipState = {
  status: "none" | "outgoing" | "incoming" | "friends";
  requestId: string | null;
};

export type ProfileDecoration = {
  id: string;
  kind: "sticker" | "note" | "theme";
  content: string;
  themeJson: Theme | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  author: { id: string; username: string; displayName: string; avatarId: string | null };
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
    `insert into profiles (user_id, theme, sections, top_friend_ids, customization, badges)
     values ($1, $2::jsonb, $3::jsonb, '[]'::jsonb, $4::jsonb, '[]'::jsonb)
     on conflict (user_id) do nothing`,
    [userId, JSON.stringify(DEFAULT_THEME), JSON.stringify(DEFAULT_SECTIONS), JSON.stringify(DEFAULT_CUSTOMIZATION)],
  );
}

export async function nextMemberNumber(): Promise<number> {
  const rows = await sql<{ n: string }>(
    "select (coalesce(max(member_number), 0) + 1)::text as n from users where is_sample = false",
  );
  return Number(rows[0]?.n ?? 1);
}

export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const rows = await sql(
    `select 1 from blocks
     where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)
     limit 1`,
    [a, b],
  );
  return rows.length > 0;
}

export async function getFriendshipState(viewerId: string | null, targetId: string): Promise<FriendshipState> {
  if (!viewerId || viewerId === targetId) return { status: "none", requestId: null };
  const rows = await sql<{ id: string; sender_id: string; receiver_id: string; status: string }>(
    `select id, sender_id, receiver_id, status from friend_requests
     where (sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1)
     order by updated_at desc limit 1`,
    [viewerId, targetId],
  );
  const row = rows[0];
  if (!row || row.status === "declined") return { status: "none", requestId: null };
  if (row.status === "accepted") return { status: "friends", requestId: row.id };
  if (row.sender_id === viewerId) return { status: "outgoing", requestId: row.id };
  return { status: "incoming", requestId: row.id };
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  if (await isBlockedEitherWay(a, b)) return false;
  const rows = await sql(
    `select 1 from friend_requests
     where status = 'accepted'
       and ((sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1))
     limit 1`,
    [a, b],
  );
  return rows.length > 0;
}

export async function getProfile(
  username: string,
  viewerId: string | null,
  options?: { countVisit?: boolean; viewerIsAdmin?: boolean },
) {
  const users = await sql<{
    id: string;
    username: string;
    display_name: string;
    bio: string;
    is_sample: boolean;
    is_admin: boolean;
    is_owner: boolean;
    is_banned: boolean;
    member_number: number | null;
    invited_by: string | null;
    created_at: string;
  }>(
    `select id, username, display_name, bio, is_sample, is_admin, is_owner, is_banned, member_number, invited_by, created_at
     from users where username = $1`,
    [username],
  );
  const user = users[0];
  if (!user) return null;
  if (user.is_banned && !options?.viewerIsAdmin) return null;
  await ensureProfile(user.id);

  if (options?.countVisit && viewerId !== user.id) {
    await sql("update profiles set visit_count = visit_count + 1 where user_id = $1", [user.id]);
  }

  const profiles = await sql<{
    avatar_media_id: string | null;
    banner_media_id: string | null;
    song_media_id: string | null;
    background_media_id: string | null;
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
    allow_friend_decorations: boolean;
    pinned_post_id: string | null;
    badges: string[];
    customization: ProfileCustomization;
    visit_count: number;
  }>("select * from profiles where user_id = $1", [user.id]);
  const profile = profiles[0];

  let bannerKind: string | null = null;
  if (profile.banner_media_id) {
    const bm = await sql<{ kind: string }>("select kind from media where id = $1", [profile.banner_media_id]);
    bannerKind = bm[0]?.kind ?? "image";
  }

  let invitedBy: { username: string; displayName: string } | null = null;
  if (user.invited_by) {
    const inv = await sql<{ username: string; display_name: string }>(
      "select username, display_name from users where id = $1",
      [user.invited_by],
    );
    if (inv[0]) invitedBy = { username: inv[0].username, displayName: inv[0].display_name };
  }

  const friendIds = Array.isArray(profile.top_friend_ids) ? profile.top_friend_ids : [];
  const friends = friendIds.length
    ? await sql<{ id: string; username: string; display_name: string; avatar_media_id: string | null }>(
        `select u.id, u.username, u.display_name, p.avatar_media_id
         from users u left join profiles p on p.user_id = u.id
         where u.id = any($1::uuid[]) and u.is_banned = false`,
        [friendIds],
      )
    : [];

  const [followerCount, followingCount, friendsCount] = await Promise.all([
    sql<{ n: string }>("select count(*)::text as n from follows where followee_id = $1", [user.id]),
    sql<{ n: string }>("select count(*)::text as n from follows where follower_id = $1", [user.id]),
    sql<{ n: string }>(
      "select count(*)::text as n from friend_requests where status = 'accepted' and (sender_id = $1 or receiver_id = $1)",
      [user.id],
    ),
  ]);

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

  const friendship = await getFriendshipState(viewerId, user.id);

  const decRows = await sql<{
    id: string;
    kind: "sticker" | "note" | "theme";
    content: string;
    theme_json: Theme | null;
    status: "pending" | "approved" | "rejected";
    created_at: string;
    author_id: string;
    username: string;
    display_name: string;
    avatar_media_id: string | null;
  }>(
    `select d.id, d.kind, d.content, d.theme_json, d.status, d.created_at,
            u.id as author_id, u.username, u.display_name, p.avatar_media_id
     from profile_decorations d
     join users u on u.id = d.author_id
     left join profiles p on p.user_id = u.id
     where d.target_user_id = $1
       and u.is_banned = false
       and (d.status = 'approved' or ($2::boolean and d.status = 'pending'))
     order by d.created_at desc
     limit 50`,
    [user.id, viewerId === user.id || Boolean(options?.viewerIsAdmin)],
  );

  const decorations: ProfileDecoration[] = decRows.map((d) => ({
    id: d.id,
    kind: d.kind,
    content: d.content,
    themeJson: d.theme_json ? sanitizeTheme(d.theme_json) : null,
    status: d.status,
    createdAt: d.created_at,
    author: {
      id: d.author_id,
      username: d.username,
      displayName: d.display_name,
      avatarId: d.avatar_media_id,
    },
  }));

  const posts = blocked ? [] : await listPosts({ profileId: user.id, viewerId, includeHidden: viewerId === user.id });

  // Order pinned post first if present
  let orderedPosts = posts;
  if (profile.pinned_post_id) {
    const pinned = posts.find((p) => p.id === profile.pinned_post_id);
    if (pinned) {
      orderedPosts = [pinned, ...posts.filter((p) => p.id !== profile.pinned_post_id)];
    }
  }

  const isFoundingMember = !user.is_sample && user.member_number != null && user.member_number <= 100;

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    bio: user.bio,
    isSample: user.is_sample,
    isAdmin: user.is_admin,
    isOwner: user.is_owner,
    isBanned: user.is_banned,
    memberNumber: user.member_number,
    isFoundingMember,
    invitedBy,
    visitCount: Number(profile.visit_count ?? 0),
    blocked,
    createdAt: user.created_at,
    avatarId: profile.avatar_media_id,
    bannerId: profile.banner_media_id,
    bannerKind,
    songId: profile.song_media_id,
    backgroundMediaId: profile.background_media_id,
    tickerText: profile.ticker_text,
    tickerSpeed: profile.ticker_speed,
    tickerColor: profile.ticker_color,
    tickerFont: profile.ticker_font,
    theme: sanitizeTheme(profile.theme),
    customization: sanitizeCustomization(profile.customization),
    badges: Array.isArray(profile.badges) ? profile.badges.filter((b) => typeof b === "string").slice(0, 8) : [],
    pinnedPostId: profile.pinned_post_id,
    allowFriendDecorations: profile.allow_friend_decorations !== false,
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
    friendsCount: Number(friendsCount[0]?.n ?? 0),
    following,
    friendship,
    decorations,
    posts: orderedPosts,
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
    const p = `$${params.length}`;
    where.push(
      `p.status = 'published' and (
        p.author_id = ${p}
        or p.author_id in (select followee_id from follows where follower_id = ${p})
        or p.author_id in (
          select case when sender_id = ${p} then receiver_id else sender_id end
          from friend_requests
          where status = 'accepted' and (sender_id = ${p} or receiver_id = ${p})
        )
      )`,
    );
  } else {
    where.push(`p.status = 'published'`);
  }
  where.push(`p.status <> 'removed'`);
  where.push(`u.is_banned = false`);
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
    const [media, reactRows] = await Promise.all([
      sql<{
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
      ),
      sql<{ emoji: string; cnt: string; reacted: boolean }>(
        `select emoji, count(*)::text as cnt,
                bool_or(user_id = $2) as reacted
         from post_reactions
         where post_id = $1
         group by emoji
         order by count(*) desc, emoji asc`,
        [row.id, opts.viewerId],
      ),
    ]);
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
      reactions: reactRows.map((r) => ({ emoji: r.emoji, count: Number(r.cnt), reacted: Boolean(r.reacted) })),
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
  if (used + extraBytes > 200 * 1024 * 1024) return "You have reached your storage limit (max 200 MB per account).";
  if (recent >= 40) return "You have reached the upload limit (max 40 files per hour). Please try again later.";
  return null;
}
