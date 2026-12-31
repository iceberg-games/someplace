-- YouTube-style video features, deep customization, theme gallery, and growth/streaks

alter table posts add column if not exists title text not null default '';
alter table posts add column if not exists category text not null default 'Other';
alter table posts add column if not exists tags jsonb not null default '[]'::jsonb;
alter table posts add column if not exists thumbnail_media_id uuid references media(id) on delete set null;
alter table posts add column if not exists duration_sec integer;
alter table posts add column if not exists is_short boolean not null default false;
alter table posts add column if not exists view_count integer not null default 0;
alter table posts add column if not exists scheduled_for timestamptz;
alter table posts add column if not exists post_type text not null default 'post';
alter table posts add column if not exists poll_options jsonb not null default '[]'::jsonb;

create index if not exists posts_category_idx on posts (category);
create index if not exists posts_is_short_idx on posts (is_short) where is_short = true;
create index if not exists posts_view_count_idx on posts (view_count desc);

create table if not exists post_dislikes (
  user_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists post_views (
  id uuid primary key,
  post_id uuid not null references posts(id) on delete cascade,
  viewer_id uuid references users(id) on delete set null,
  viewer_key text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists post_views_post_created on post_views (post_id, created_at desc);

alter table comments add column if not exists parent_id uuid references comments(id) on delete cascade;
alter table comments add column if not exists is_pinned boolean not null default false;
create index if not exists comments_parent_idx on comments (parent_id);

create table if not exists subscriptions (
  subscriber_id uuid not null references users(id) on delete cascade,
  channel_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, channel_id),
  check (subscriber_id <> channel_id)
);
create index if not exists subscriptions_channel_idx on subscriptions (channel_id, created_at desc);

create table if not exists playlists (
  id uuid primary key,
  owner_id uuid not null references users(id) on delete cascade,
  title text not null,
  description text not null default '',
  is_watch_later boolean not null default false,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists playlists_owner_idx on playlists (owner_id, created_at desc);

create table if not exists playlist_items (
  playlist_id uuid not null references playlists(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, post_id)
);

create table if not exists watch_history (
  user_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  progress_sec integer not null default 0,
  duration_sec integer not null default 0,
  watched_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists watch_history_user_idx on watch_history (user_id, watched_at desc);

create table if not exists poll_votes (
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  option_index integer not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists notifications (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  actor_id uuid references users(id) on delete set null,
  kind text not null,
  post_id uuid references posts(id) on delete cascade,
  message text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, read_at, created_at desc);

create table if not exists shared_themes (
  id uuid primary key,
  author_id uuid not null references users(id) on delete cascade,
  name text not null,
  description text not null default '',
  theme_json jsonb not null,
  customization_json jsonb not null default '{}'::jsonb,
  uses_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists shared_themes_popular_idx on shared_themes (uses_count desc, created_at desc);

alter table profiles add column if not exists trailer_media_id uuid references media(id) on delete set null;
alter table profiles add column if not exists featured_post_id uuid references posts(id) on delete set null;
alter table profiles add column if not exists channel_accent text not null default '';
alter table profiles add column if not exists playlist_media_ids jsonb not null default '[]'::jsonb;
alter table profiles add column if not exists custom_reactions jsonb not null default '[]'::jsonb;
alter table profiles add column if not exists widgets jsonb not null default '{}'::jsonb;

alter table users add column if not exists visit_streak integer not null default 0;
alter table users add column if not exists upload_streak integer not null default 0;
alter table users add column if not exists last_visit_date text not null default '';
alter table users add column if not exists last_upload_date text not null default '';
alter table users add column if not exists best_visit_streak integer not null default 0;
