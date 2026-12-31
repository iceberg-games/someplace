-- Google sign-in, owner admin, IP bans (off by default), rich profile customization,
-- friends workflow, friend profile decorations, and direct chat.

alter table users add column if not exists google_sub text;
alter table users add column if not exists google_email text;
alter table users add column if not exists is_owner boolean not null default false;
alter table users add column if not exists is_banned boolean not null default false;
alter table users add column if not exists banned_at timestamptz;
alter table users add column if not exists ban_reason text;
create unique index if not exists users_google_sub_idx on users (google_sub) where google_sub is not null;

alter table sessions add column if not exists ip_address text;
alter table sessions add column if not exists user_agent text;
alter table sessions add column if not exists last_seen_at timestamptz not null default now();

alter table profiles add column if not exists allow_friend_decorations boolean not null default true;
alter table profiles add column if not exists pinned_post_id uuid references posts(id) on delete set null;
alter table profiles add column if not exists background_media_id uuid references media(id) on delete set null;
alter table profiles add column if not exists badges jsonb not null default '[]'::jsonb;
alter table profiles add column if not exists customization jsonb not null default '{}'::jsonb;

create table if not exists friend_requests (
  id uuid primary key,
  sender_id uuid not null references users(id) on delete cascade,
  receiver_id uuid not null references users(id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sender_id, receiver_id),
  check (sender_id <> receiver_id)
);
create index if not exists friend_requests_receiver on friend_requests (receiver_id, status);
create index if not exists friend_requests_sender on friend_requests (sender_id, status);

create table if not exists profile_decorations (
  id uuid primary key,
  target_user_id uuid not null references users(id) on delete cascade,
  author_id uuid not null references users(id) on delete cascade,
  kind text not null,
  content text not null default '',
  theme_json jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
create index if not exists profile_decorations_target on profile_decorations (target_user_id, status);

create table if not exists direct_messages (
  id uuid primary key,
  sender_id uuid not null references users(id) on delete cascade,
  receiver_id uuid not null references users(id) on delete cascade,
  body text not null default '',
  gif_url text,
  gif_preview text,
  read_at timestamptz,
  removed_at timestamptz,
  removed_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists direct_messages_pair on direct_messages (sender_id, receiver_id, created_at desc);
create index if not exists direct_messages_receiver_unread on direct_messages (receiver_id, read_at) where read_at is null and removed_at is null;

create table if not exists banned_ips (
  id uuid primary key,
  ip_address text not null,
  user_id uuid references users(id) on delete set null,
  user_agent text,
  reason text not null default '',
  banned_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists banned_ips_ip on banned_ips (ip_address);

-- Growth & community features: invited_by, founding member number, visitor counts, post reactions
alter table users add column if not exists invited_by uuid references users(id) on delete set null;
alter table users add column if not exists member_number integer;
alter table profiles add column if not exists visit_count integer not null default 0;

create table if not exists post_reactions (
  user_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id, emoji)
);
create index if not exists post_reactions_post on post_reactions (post_id);
