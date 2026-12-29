-- Aisle of the Damned: a bag twice the size (Tim, 2026-12-29: "double bag size").
-- 50 slots where everyone had 25, and 52 where the Bag of Holding On had 27. Still six locks, and any slot of the bag
-- can have one. js/net.js RULES has the same numbers; tools/backend-bag.mjs compares them and plays it.
-- Nothing in a bag moves. The client goes by the bag_slots it is sent, so this may run before or after a deploy.
-- Safe to run again.

insert into aotd.config (key, value) values ('bag_slots', '50'::jsonb), ('bag_slots_holding_on', '52'::jsonb)
on conflict (key) do update set value = excluded.value;

-- The tables' own checks stopped at slot 26. Each is widened in one statement, so there is no moment without it.
do $$
declare v_name text;
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'aotd.items'::regclass and conname = 'items_container_slot'
                   and pg_catalog.pg_get_constraintdef(oid) like '%slot <= 51%') then
    alter table aotd.items drop constraint if exists items_container_slot, add constraint items_container_slot check (
         (container = 'bag'    and slot >= 0 and slot <= 51 and corpse_id is null)
      or (container = 'bank'   and slot >= 0 and slot <= 79 and corpse_id is null)
      or (container = 'cart'   and slot >= 0 and slot <= 15 and corpse_id is null)
      or (container in ('equip', 'shelf') and slot is null and corpse_id is null)
      or (container = 'corpse' and slot is null and corpse_id is not null));
  end if;
  for v_name in select conname from pg_catalog.pg_constraint where conrelid = 'aotd.characters'::regclass and contype = 'c'
                   and pg_catalog.pg_get_constraintdef(oid) like '%goods_slot <= 26%' loop
    execute format('alter table aotd.characters drop constraint %I, add constraint characters_goods_slot_check check (goods_slot is null or goods_slot between 0 and 51)', v_name);
  end loop;
end;
$$;

create or replace function aotd.bag_slots(p_character uuid) returns int
language sql stable security definer set search_path = '' as $$
  select aotd.cfg(case when aotd.has_unlock(p_character, 'leg_bag_holding_on') then 'bag_slots_holding_on' else 'bag_slots' end)::int
$$;

create or replace function aotd.valid_protected(s smallint[]) returns boolean
language sql immutable set search_path = '' as $$
  select s is not null
     and cardinality(s) = 6
     and 0 <= all (s) and 51 >= all (s)
     and (select count(distinct x) from unnest(s) x) = 6
$$;

update aotd.legendaries set effect = replace(effect, '27 slots', '52 slots') where id = 'leg_bag_holding_on';
