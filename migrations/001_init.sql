create table if not exists users (
  id uuid primary key,
  username text unique not null,
  display_name text not null,
  password_hash text not null,
  bio text not null default '',
  is_sample boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  token_hash text unique not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists media (
  id uuid primary key,
  owner_id uuid not null references users(id) on delete cascade,
  kind text not null,
  mime text not null,
  filename text not null,
  bytes bytea not null,
  byte_size integer not null,
  allow_download boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  user_id uuid primary key references users(id) on delete cascade,
  avatar_media_id uuid references media(id) on delete set null,
  banner_media_id uuid references media(id) on delete set null,
  song_media_id uuid references media(id) on delete set null,
  ticker_text text not null default '',
  ticker_speed integer not null default 22,
  ticker_color text not null default '',
  ticker_font text not null default 'ui',
  theme jsonb not null,
  saved_styles jsonb not null default '[]',
  apply_theme_to_app boolean not null default false,
  sections jsonb not null,
  top_friend_ids jsonb not null default '[]',
  layout text not null default 'comfortable'
);

create table if not exists posts (
  id uuid primary key,
  author_id uuid not null references users(id) on delete cascade,
  body text not null default '',
  status text not null default 'checking',
  block_message text,
  is_sample boolean not null default false,
  repost_of uuid references posts(id) on delete set null,
  gif_url text,
  gif_preview text,
  gif_source text,
  declared_original boolean not null default false,
  declared_rights boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists post_media (
  post_id uuid not null references posts(id) on delete cascade,
  media_id uuid not null references media(id) on delete cascade,
  position integer not null default 0,
  primary key (post_id, media_id)
);

create table if not exists likes (
  user_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists comments (
  id uuid primary key,
  post_id uuid not null references posts(id) on delete cascade,
  author_id uuid not null references users(id) on delete cascade,
  body text not null default '',
  gif_url text,
  gif_preview text,
  created_at timestamptz not null default now()
);

create table if not exists follows (
  follower_id uuid not null references users(id) on delete cascade,
  followee_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id)
);

create table if not exists reports (
  id uuid primary key,
  reporter_id uuid not null references users(id) on delete cascade,
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists moderation_items (
  id uuid primary key,
  post_id uuid references posts(id) on delete cascade,
  media_id uuid references media(id) on delete set null,
  author_id uuid not null references users(id) on delete cascade,
  kind text not null,
  reason text not null,
  check_one text not null default '',
  check_two text not null default '',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists app_secrets (
  name text primary key,
  value text not null
);

create index if not exists posts_author_created on posts (author_id, created_at desc);
create index if not exists posts_status_created on posts (status, created_at desc);
create index if not exists comments_post on comments (post_id, created_at);
create index if not exists sessions_user on sessions (user_id);
