
create table if not exists new_year_inventory (
  user_id uuid not null references users(id) on delete cascade,
  item_id text not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create table if not exists new_year_equipped (
  user_id uuid not null references users(id) on delete cascade,
  slot text not null check (slot in ('avatar','frame','badge')),
  item_id text not null,
  primary key (user_id, slot),
  foreign key (user_id, item_id) references new_year_inventory(user_id, item_id) on delete cascade
);
create table if not exists new_year_auto_grants (
  user_id uuid not null references users(id) on delete cascade,
  year integer not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, year)
);
