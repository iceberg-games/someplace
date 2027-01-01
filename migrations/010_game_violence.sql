create table if not exists game_violence_posts (
 post_id uuid primary key references posts(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table if not exists game_violence_media (
 media_id uuid primary key references media(id) on delete cascade
);
