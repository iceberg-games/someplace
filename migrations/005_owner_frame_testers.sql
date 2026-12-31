-- Exclusive owner avatar frame, tester sash role.
alter table users add column if not exists is_tester boolean not null default false;

-- Equip the exclusive frame on the owner account spof by default.
-- Only runs once, and only if spof has not already chosen a frame.
update profiles p
set customization = coalesce(p.customization, '{}'::jsonb) || '{"avatarFrame":"owner"}'::jsonb
from users u
where p.user_id = u.id
  and lower(u.username) = 'spof'
  and coalesce(p.customization->>'avatarFrame', '') in ('', 'none');

-- Grant the TESTERS sash to the account named PPDIDDY (username or display name, case-insensitive).
update users
set is_tester = true
where lower(username) = 'ppdiddy' or lower(display_name) = 'ppdiddy';

create table if not exists moderation_log (
  id uuid primary key,
  actor_id uuid references users(id) on delete set null,
  actor_username text not null,
  target_id uuid references users(id) on delete set null,
  target_username text not null,
  action text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists moderation_log_created on moderation_log(created_at desc);
