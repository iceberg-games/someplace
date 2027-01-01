alter table new_year_equipped drop constraint if exists new_year_equipped_slot_check;
alter table new_year_equipped add constraint new_year_equipped_slot_check check (slot in ('avatar','frame','badge','banner','icon'));
