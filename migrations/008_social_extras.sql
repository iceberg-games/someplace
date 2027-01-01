-- Saved posts, presence, chat typing, comment reactions, milestone confetti
create table if not exists saved_posts (
  user_id uuid not null references users(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists saved_posts_user_idx on saved_posts (user_id, created_at desc);

alter table users add column if not exists last_seen_at timestamptz;

create table if not exists chat_typing (
  user_id uuid not null references users(id) on delete cascade,
  peer_id uuid not null references users(id) on delete cascade,
  typing_at timestamptz not null default now(),
  primary key (user_id, peer_id)
);

create table if not exists comment_reactions (
  comment_id uuid not null references comments(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, emoji)
);

create table if not exists milestone_seen (
  user_id uuid not null references users(id) on delete cascade,
  milestone text not null,
  seen_at timestamptz not null default now(),
  primary key (user_id, milestone)
);
