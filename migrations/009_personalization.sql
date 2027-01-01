create table if not exists user_personalization (
 user_id uuid primary key references users(id) on delete cascade,
 settings jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
create table if not exists post_styles (
 post_id uuid primary key references posts(id) on delete cascade,
 background text not null default 'default'
);
