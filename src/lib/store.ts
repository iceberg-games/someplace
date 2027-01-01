import { sql } from "./db";
import { visibleAvatarFrame } from "./perks";
import { computeEarnedBadges, type EarnedBadge } from "./streaks";
import {
  DEFAULT_CUSTOMIZATION,
  DEFAULT_SECTIONS,
  DEFAULT_THEME,
  mergeSections,
  sanitizeCustomization,
  sanitizeTheme,
  sanitizeWidgets,
  type ProfileCustomization,
  type ProfileSection,
  type ProfileWidgets,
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
  title: string;
  body: string;
  category: string;
  tags: string[];
  postType: string;
  pollOptions: string[];
  pollCounts: number[];
  myPollVote: number | null;
  thumbnailId: string | null;
  durationSec: number | null;
  isShort: boolean;
  viewCount: number;
  scheduledFor: string | null;
  status: string;
  blockMessage: string | null;
  isSample: boolean;
  createdAt: string;
  gifUrl: string | null;
  gifPreview: string | null;
  gifSource: string | null;
  declaredOriginal: boolean;
  declaredRights: boolean;
  author: {
    id: string;
    username: string;
    displayName: string;
    isSample: boolean;
    avatarId: string | null;
    subscriberCount: number;
    subscribed: boolean;
    customReactions: string[];
  };
  media: PublicMedia[];
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
  liked: boolean;
  disliked: boolean;
  reactions: PostReaction[];
  repostOf: string | null;
  repostAuthor: string | null;
  gameViolence?: boolean;
  saved?: boolean;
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

export type PublicPlaylistSummary = {
  id: string;
  title: string;
  description: string;
  isWatchLater: boolean;
  isPublic: boolean;
  itemCount: number;
  coverMediaId: string | null;
  createdAt: string;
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

export async function ensureWatchLater(userId: string): Promise<string> {
  const existing = await sql<{ id: string }>(
    "select id from playlists where owner_id = $1 and is_watch_later = true limit 1",
    [userId],
  );
  if (existing[0]) return existing[0].id;
  const id = crypto.randomUUID();
  await sql(
    "insert into playlists (id, owner_id, title, description, is_watch_later, is_public) values ($1,$2,'Watch Later','Saved to watch later',true,false)",
    [id, userId],
  );
  return id;
}

export async function publishDueScheduledPosts(): Promise<void> {
  try {
    await sql(
      "update posts set status = 'published', scheduled_for = null where status = 'scheduled' and scheduled_for is not null and scheduled_for <= now()",
    );
  } catch {
    // ignore
  }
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
    visit_streak: number;
    upload_streak: number;
    best_visit_streak: number;
    created_at: string;
  }>(
    `select id, username, display_name, bio, is_sample, is_admin, is_owner, is_tester, profile_locked, is_banned, member_number, invited_by,
            coalesce(visit_streak, 0) as visit_streak, coalesce(upload_streak, 0) as upload_streak,
            coalesce(best_visit_streak, 0) as best_visit_streak, created_at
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
    trailer_media_id: string | null;
    featured_post_id: string | null;
    channel_accent: string;
    playlist_media_ids: string[];
    custom_reactions: string[];
    widgets: ProfileWidgets;
    ticker_text: string;
    ticker_speed: number;
    ticker_color: string;
    ticker_font: string;
    theme: Theme;
    saved_styles: Theme[];
    apply_theme_to_app: boolean;
    sections: ProfileSection[];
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

  const playlistMediaIds = Array.isArray(profile.playlist_media_ids)
    ? profile.playlist_media_ids.filter((id) => typeof id === "string").slice(0, 12)
    : [];
  const playlistTracks = playlistMediaIds.length
    ? await sql<{ id: string; filename: string; mime: string }>(
        "select id, filename, mime from media where id = any($1::uuid[]) and kind = 'audio'",
        [playlistMediaIds],
      )
    : [];

  const [followerCount, followingCount, friendsCount, subscriberCount, totalViewsRow, publicPlaylists] = await Promise.all([
    sql<{ n: string }>("select count(*)::text as n from follows where followee_id = $1", [user.id]),
    sql<{ n: string }>("select count(*)::text as n from follows where follower_id = $1", [user.id]),
    sql<{ n: string }>(
      "select count(*)::text as n from friend_requests where status = 'accepted' and (sender_id = $1 or receiver_id = $1)",
      [user.id],
    ),
    sql<{ n: string }>("select count(*)::text as n from subscriptions where channel_id = $1", [user.id]),
    sql<{ n: string }>("select coalesce(sum(view_count), 0)::text as n from posts where author_id = $1 and status = 'published'", [user.id]),
    sql<{
      id: string;
      title: string;
      description: string;
      is_watch_later: boolean;
      is_public: boolean;
      created_at: string;
      item_count: string;
      cover_media_id: string | null;
    }>(
      `select pl.id, pl.title, pl.description, pl.is_watch_later, pl.is_public, pl.created_at,
              (select count(*)::text from playlist_items pi where pi.playlist_id = pl.id) as item_count,
              (select coalesce(p.thumbnail_media_id, (select pm.media_id from post_media pm where pm.post_id = p.id order by pm.position limit 1))
               from playlist_items pi join posts p on p.id = pi.post_id
               where pi.playlist_id = pl.id order by pi.position, pi.added_at desc limit 1) as cover_media_id
       from playlists pl
       where pl.owner_id = $1 and (pl.is_public = true or $2::boolean)
       order by pl.is_watch_later desc, pl.created_at desc
       limit 20`,
      [user.id, viewerId === user.id],
    ),
  ]);

  let following = false;
  let subscribed = false;
  let blocked = false;
  if (viewerId) {
    const [followRow, subRow] = await Promise.all([
      sql("select 1 from follows where follower_id = $1 and followee_id = $2", [viewerId, user.id]),
      sql("select 1 from subscriptions where subscriber_id = $1 and channel_id = $2", [viewerId, user.id]),
    ]);
    following = followRow.length > 0;
    subscribed = subRow.length > 0;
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

  let orderedPosts = posts;
  if (profile.pinned_post_id) {
    const pinned = posts.find((p) => p.id === profile.pinned_post_id);
    if (pinned) {
      orderedPosts = [pinned, ...posts.filter((p) => p.id !== profile.pinned_post_id)];
    }
  }

  const isFoundingMember = !user.is_sample && user.member_number != null && user.member_number <= 100;
  const subCountNum = Number(subscriberCount[0]?.n ?? 0);
  const totalViewsNum = Number(totalViewsRow[0]?.n ?? 0);
  const earnedBadges: EarnedBadge[] = computeEarnedBadges({
    visitStreak: Number(user.visit_streak ?? 0),
    uploadStreak: Number(user.upload_streak ?? 0),
    postCount: posts.filter((p) => p.status === "published").length,
    subscriberCount: subCountNum,
    totalViews: totalViewsNum,
  });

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
    totalViews: totalViewsNum,
    visitStreak: Number(user.visit_streak ?? 0),
    uploadStreak: Number(user.upload_streak ?? 0),
    bestVisitStreak: Number(user.best_visit_streak ?? 0),
    earnedBadges,
    blocked,
    createdAt: user.created_at,
    avatarId: profile.avatar_media_id,
    bannerId: profile.banner_media_id,
    bannerKind,
    songId: profile.song_media_id,
    backgroundMediaId: profile.background_media_id,
    trailerId: profile.trailer_media_id ?? null,
    featuredPostId: profile.featured_post_id ?? null,
    channelAccent: profile.channel_accent ?? "",
    playlistMediaIds,
    playlistTracks: playlistMediaIds
      .map((id) => playlistTracks.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => ({ id: t!.id, filename: t!.filename, mime: t!.mime })),
    customReactions: Array.isArray(profile.custom_reactions)
      ? profile.custom_reactions.filter((e) => typeof e === "string" && e.trim()).slice(0, 8)
      : [],
    widgets: sanitizeWidgets(profile.widgets),
    tickerText: profile.ticker_text,
    tickerSpeed: profile.ticker_speed,
    tickerColor: profile.ticker_color,
    tickerFont: profile.ticker_font,
    theme: sanitizeTheme(
      profile.theme?.id === "owner-rainbow" && !(user.is_owner && user.username.toLowerCase() === "spof")
        ? { ...profile.theme, id: "custom" }
        : profile.theme,
    ),
    customization: {
      ...sanitizeCustomization(profile.customization),
      avatarOverlay: sanitizeCustomization(profile.customization).avatarOverlay === "owner-rainbow" && !(user.is_owner && user.username.toLowerCase() === "spof")
        ? "none"
        : sanitizeCustomization(profile.customization).avatarOverlay,
      avatarFrame: visibleAvatarFrame(sanitizeCustomization(profile.customization).avatarFrame, user.is_owner ? user.username : "") as ProfileCustomization["avatarFrame"],
    },
    isTester: Boolean((user as typeof user & { is_tester?: boolean }).is_tester),
    profileLocked: Boolean((user as typeof user & { profile_locked?: boolean }).profile_locked),
    badges: Array.isArray(profile.badges) ? profile.badges.filter((b) => typeof b === "string" && ((b !== "owner" && b !== "founder") || (user.is_owner && user.username.toLowerCase() === "spof"))).slice(0, 8) : [],
    pinnedPostId: profile.pinned_post_id,
    allowFriendDecorations: profile.allow_friend_decorations !== false,
    savedStyles: Array.isArray(profile.saved_styles) ? profile.saved_styles.map((item) => sanitizeTheme(item)) : [],
    applyThemeToApp: profile.apply_theme_to_app,
    sections: mergeSections(profile.sections),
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
    subscriberCount: subCountNum,
    following,
    subscribed,
    friendship,
    decorations,
    playlists: publicPlaylists.map((pl): PublicPlaylistSummary => ({
      id: pl.id,
      title: pl.title,
      description: pl.description,
      isWatchLater: pl.is_watch_later,
      isPublic: pl.is_public,
      itemCount: Number(pl.item_count ?? 0),
      coverMediaId: pl.cover_media_id,
      createdAt: pl.created_at,
    })),
    posts: orderedPosts,
  };
}

export async function listPosts(opts: {
  viewerId: string | null;
  feedFor?: string;
  subscriptionsFor?: string;
  profileId?: string;
  discover?: boolean;
  trending?: boolean;
  forYouFor?: string;
  shortsOnly?: boolean;
  draftsFor?: string;
  category?: string;
  tag?: string;
  query?: string;
  mediaKind?: string;
  includeHidden?: boolean;
  postId?: string;
  savedFor?: string;
  limit?: number;
}): Promise<PublicPost[]> {
  await publishDueScheduledPosts();
  const params: unknown[] = [];
  const where: string[] = [];
  let orderBy = "p.created_at desc";

  if (opts.postId) {
    params.push(opts.postId);
    where.push(`p.id = $${params.length}`);
  } else if (opts.draftsFor) {
    params.push(opts.draftsFor);
    where.push(`p.author_id = $${params.length} and p.status in ('draft', 'scheduled')`);
  } else if (opts.savedFor) {
    params.push(opts.savedFor);
    where.push(`p.status = 'published' and exists (select 1 from saved_posts sp where sp.post_id = p.id and sp.user_id = $${params.length})`);
    orderBy = `(select sp.created_at from saved_posts sp where sp.post_id = p.id and sp.user_id = $${params.length}) desc`;
  } else if (opts.profileId) {
    params.push(opts.profileId);
    where.push(`p.author_id = $${params.length}`);
    if (!opts.includeHidden) where.push(`p.status = 'published'`);
  } else if (opts.subscriptionsFor) {
    params.push(opts.subscriptionsFor);
    const p = `$${params.length}`;
    where.push(`p.status = 'published' and p.author_id in (select channel_id from subscriptions where subscriber_id = ${p})`);
  } else if (opts.feedFor) {
    params.push(opts.feedFor);
    const p = `$${params.length}`;
    where.push(
      `p.status = 'published' and (
        p.author_id = ${p}
        or p.author_id in (select followee_id from follows where follower_id = ${p})
        or p.author_id in (select channel_id from subscriptions where subscriber_id = ${p})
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

  if (opts.shortsOnly) {
    where.push(
      `(p.is_short = true or exists (select 1 from post_media pm join media m on m.id = pm.media_id where pm.post_id = p.id and m.kind = 'video'))`,
    );
    orderBy = "p.is_short desc, p.created_at desc";
  }

  if (opts.category && opts.category !== "All") {
    params.push(opts.category);
    where.push(`lower(p.category) = lower($${params.length})`);
  }

  if (opts.tag) {
    params.push(JSON.stringify([opts.tag.toLowerCase()]));
    where.push(`p.tags @> $${params.length}::jsonb`);
  }

  if (opts.query) {
    params.push(`%${opts.query.trim().toLowerCase()}%`);
    const q = `$${params.length}`;
    where.push(`(lower(p.title) like ${q} or lower(p.body) like ${q} or lower(u.username) like ${q} or lower(u.display_name) like ${q} or lower(p.tags::text) like ${q})`);
  }

  if (opts.mediaKind && opts.mediaKind !== "all") {
    if (opts.mediaKind === "gif") {
      where.push(`(p.gif_url is not null or exists (select 1 from post_media pm join media m on m.id = pm.media_id where pm.post_id = p.id and m.mime = 'image/gif'))`);
    } else {
      params.push(opts.mediaKind);
      where.push(`exists (select 1 from post_media pm join media m on m.id = pm.media_id where pm.post_id = p.id and m.kind = $${params.length})`);
    }
  }

  if (opts.trending) {
    orderBy = "(coalesce(p.view_count, 0) + (select count(*) from likes l where l.post_id = p.id) * 4 + (select count(*) from comments c where c.post_id = p.id) * 3) desc, p.created_at desc";
  } else if (opts.forYouFor) {
    params.push(opts.forYouFor);
    const fy = `$${params.length}`;
    orderBy = `(case when p.author_id in (select channel_id from subscriptions where subscriber_id = ${fy}) then 30 else 0 end + coalesce(p.view_count, 0) + (select count(*) from likes l where l.post_id = p.id) * 4) desc, p.created_at desc`;
  }

  where.push(`p.status <> 'removed'`);
  where.push(`u.is_banned = false`);
  if (opts.viewerId) {
    params.push(opts.viewerId);
    const n = "$" + params.length;
    where.push("not exists (select 1 from game_violence_posts gv join user_personalization up on up.user_id = " + n
      + " where (gv.post_id = p.id or gv.post_id = p.repost_of) and up.settings->>'hideGameViolence' = 'true')");
  }
  if (opts.viewerId && !opts.postId) {
    params.push(opts.viewerId);
    where.push(`not exists (select 1 from hidden_posts h where h.user_id = $${params.length} and h.post_id = p.id)`);
    where.push(`not exists (select 1 from blocks b where b.blocker_id = $${params.length} and b.blocked_id = p.author_id)`);
  }
  params.push(opts.viewerId);
  const viewerParam = `$${params.length}`;
  const limit = Math.min(80, Math.max(1, opts.limit ?? 60));

  const rows = await sql<{
    id: string;
    title: string;
    body: string;
    category: string;
    tags: string[];
    post_type: string;
    poll_options: string[];
    thumbnail_media_id: string | null;
    duration_sec: number | null;
    is_short: boolean;
    view_count: number;
    scheduled_for: string | null;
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
    custom_reactions: string[];
    subscriber_count: string;
    subscribed: boolean;
    like_count: string;
    dislike_count: string;
    comment_count: string;
    liked: boolean;
    disliked: boolean;
    repost_author: string | null;
    saved: boolean;
  }>(
    `select p.id, coalesce(p.title, '') as title, p.body, coalesce(p.category, 'Other') as category,
            coalesce(p.tags, '[]'::jsonb) as tags, coalesce(p.post_type, 'post') as post_type,
            coalesce(p.poll_options, '[]'::jsonb) as poll_options, p.thumbnail_media_id, p.duration_sec,
            coalesce(p.is_short, false) as is_short, coalesce(p.view_count, 0) as view_count, p.scheduled_for,
            p.status, p.block_message, p.is_sample, p.created_at, p.gif_url, p.gif_preview, p.gif_source,
            p.declared_original, p.declared_rights, p.repost_of,
            exists(select 1 from game_violence_posts gv where gv.post_id = p.id or gv.post_id = p.repost_of) as game_violence,
            u.id as author_id, u.username, u.display_name, u.is_sample as author_sample, pr.avatar_media_id,
            coalesce(pr.custom_reactions, '[]'::jsonb) as custom_reactions,
            (select count(*)::text from subscriptions s where s.channel_id = u.id) as subscriber_count,
            exists(select 1 from subscriptions s where s.channel_id = u.id and s.subscriber_id = ${viewerParam}) as subscribed,
            (select count(*)::text from likes l where l.post_id = p.id) as like_count,
            (select count(*)::text from post_dislikes d where d.post_id = p.id) as dislike_count,
            (select count(*)::text from comments c where c.post_id = p.id) as comment_count,
            exists(select 1 from likes l where l.post_id = p.id and l.user_id = ${viewerParam}) as liked,
            exists(select 1 from post_dislikes d where d.post_id = p.id and d.user_id = ${viewerParam}) as disliked,
            (select u2.username from posts rp join users u2 on u2.id = rp.author_id where rp.id = p.repost_of) as repost_author,
            exists(select 1 from saved_posts sv where sv.post_id = p.id and sv.user_id = ${viewerParam}) as saved
     from posts p
     join users u on u.id = p.author_id
     left join profiles pr on pr.user_id = u.id
     where ${where.join(" and ")}
     order by ${orderBy}
     limit ${limit}`,
    params,
  );

  const posts: PublicPost[] = [];
  for (const row of rows) {
    const pollOptions = Array.isArray(row.poll_options) ? row.poll_options.filter((o) => typeof o === "string") : [];
    const [media, reactRows, pollRows] = await Promise.all([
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
        `select emoji, count(*)::text as cnt, bool_or(user_id = $2) as reacted
         from post_reactions where post_id = $1 group by emoji order by count(*) desc`,
        [row.id, opts.viewerId],
      ),
      pollOptions.length
        ? sql<{ option_index: number; cnt: string; mine: boolean }>(
            `select option_index, count(*)::text as cnt, bool_or(user_id = $2) as mine
             from poll_votes where post_id = $1 group by option_index`,
            [row.id, opts.viewerId],
          )
        : Promise.resolve([]),
    ]);

    const pollCounts = pollOptions.map((_, idx) => Number(pollRows.find((r) => r.option_index === idx)?.cnt ?? 0));
    const myPollRow = pollRows.find((r) => r.mine);

    posts.push({
      id: row.id,
      title: row.title || "",
      body: row.body,
      category: row.category || "Other",
      tags: Array.isArray(row.tags) ? row.tags.filter((t) => typeof t === "string") : [],
      postType: row.post_type || "post",
      pollOptions,
      pollCounts,
      myPollVote: myPollRow ? myPollRow.option_index : null,
      thumbnailId: row.thumbnail_media_id ?? null,
      durationSec: row.duration_sec ?? null,
      isShort: Boolean(row.is_short),
      viewCount: Number(row.view_count ?? 0),
      scheduledFor: row.scheduled_for ?? null,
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
        subscriberCount: Number(row.subscriber_count ?? 0),
        subscribed: Boolean(row.subscribed),
        customReactions: Array.isArray(row.custom_reactions) ? row.custom_reactions.filter((e) => typeof e === "string") : [],
      },
      media: media.map(mediaUrlSafe),
      likeCount: Number(row.like_count),
      dislikeCount: Number(row.dislike_count),
      commentCount: Number(row.comment_count),
      liked: Boolean(row.liked),
      disliked: Boolean(row.disliked),
      reactions: reactRows.map((r) => ({ emoji: r.emoji, count: Number(r.cnt), reacted: Boolean(r.reacted) })),
      gameViolence: Boolean((row as typeof row & { game_violence?: boolean }).game_violence),
      repostOf: row.repost_of,
      repostAuthor: row.repost_author,
      saved: Boolean(row.saved),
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
