create table if not exists video_captions (
 media_id uuid primary key references media(id) on delete cascade,
 vtt text not null,
 updated_at timestamptz not null default now()
);
create table if not exists watch_parties (
 id uuid primary key,
 post_id uuid not null references posts(id) on delete cascade,
 host_id uuid not null references users(id) on delete cascade,
 position double precision not null default 0,
 playing boolean not null default false,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create table if not exists watch_party_messages (
 id uuid primary key,
 party_id uuid not null references watch_parties(id) on delete cascade,
 user_id uuid not null references users(id) on delete cascade,
 body text not null,
 created_at timestamptz not null default now()
);
create index if not exists watch_party_messages_party on watch_party_messages(party_id,created_at);
create table if not exists video_remixes (
 post_id uuid primary key references posts(id) on delete cascade,
 original_id uuid not null references posts(id) on delete cascade
);
