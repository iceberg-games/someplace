alter table users add column if not exists profile_locked boolean not null default false;
alter table media add column if not exists moderator_avatar boolean not null default false;
