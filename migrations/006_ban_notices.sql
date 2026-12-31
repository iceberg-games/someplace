-- Tokens used only to show a ban notice. They never grant access to an account.
create table if not exists ban_notices (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists ban_notices_user on ban_notices(user_id);
