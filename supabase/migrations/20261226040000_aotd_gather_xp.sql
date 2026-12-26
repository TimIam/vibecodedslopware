-- Aisle of the Damned: gathering pays four times the XP (Tim, 2026-12-26: "increase the gathering experience by like 4x").
-- The XP for a herb, a vein, a tree, a hide, a mushroom, a fish or a harvest is worked out by the client (js/world.js
-- xpForWork, GATHER_XP_MULT) and only capped here, by claim_loot's budget. That was level x 4 a second: 4 a second at
-- level 1, where one herb now pays 80. It is level x 4 + 10 a second now. Nothing else in claim_loot changes: it is the
-- one of 20261224180000_aotd_farming.sql. Older clients are paid as before. Safe to run again.
create or replace function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_secs numeric; v_bonus numeric := 0;
  v_max_items int; v_max_rare int; v_max_gold bigint; v_max_xp bigint;
  v_d jsonb; v_def aotd.item_defs; v_kind text; v_rarity text; v_lvl int; v_why text; v_new aotd.items; v_req int; v_qty int; v_prof text;
  v_granted jsonb := '[]'::jsonb; v_refused jsonb := '[]'::jsonb; v_n int := 0; v_rare int := 0;
  v_gold bigint; v_xp bigint;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  perform set_config('aotd.looter', v_c.id::text, true);     -- what give_gear and give_stack make from here on is this character's loot
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  if v_pvp then v_bonus := aotd.cfg('pvp_drop_bonus'); end if;
  v_secs := least(extract(epoch from now() - v_c.loot_claimed_at), 600);
  v_max_items := least(12, floor(v_secs / 5 * (1 + v_bonus))::int);
  v_max_rare := 1 + floor(v_secs / 300)::int;
  v_max_gold := floor(v_c.level * v_secs / 2)::bigint;
  v_max_xp := floor(v_secs * (v_c.level * 4 + 10))::bigint;      -- js/net.js lootBudget
  v_gold := least(greatest(coalesce(p_gold, 0), 0), v_max_gold);
  v_xp := least(greatest(coalesce(p_xp, 0), 0), v_max_xp);

  for v_d in select value from jsonb_array_elements(case when jsonb_typeof(p_drops) = 'array' then p_drops else '[]'::jsonb end) loop
    v_kind := v_d ->> 'kind';
    v_why := null;
    if v_n >= v_max_items then v_why := 'over the drop budget for this window'; end if;
    if v_why is null and v_kind = 'gear' then
      v_rarity := coalesce(v_d ->> 'rarity', 'common');
      v_lvl := coalesce((v_d ->> 'level')::int, 1);
      if v_rarity = 'masterwork' or not exists (select 1 from aotd.rarities where id = v_rarity) then v_why := 'bad rarity';
      elsif v_rarity in ('epic', 'legendary') and v_rare >= v_max_rare then v_why := 'over the epic budget for this window';
      elsif v_lvl < 1 or v_lvl > least(25, v_c.level + 3) then v_why := 'item level too high';
      elsif coalesce(v_d ->> 'name', '') !~ '^[A-Za-z0-9 ''.,:!&()-]{1,80}$' then v_why := 'bad name';
      else v_why := aotd.gear_violation(v_d ->> 'base', v_lvl, v_rarity, null, v_d ->> 'profile', coalesce(v_d -> 'stats', '{}'));
      end if;
      if v_why is null then
        begin
          v_new := aotd.give_gear(v_c.id, v_d ->> 'base', v_d ->> 'name', v_lvl, v_rarity, v_d ->> 'profile', v_d -> 'stats', null, null, coalesce(v_d -> 'display', '{}'));
          v_granted := v_granted || jsonb_build_array(aotd.item_json(v_new));
          v_n := v_n + 1;
          if v_rarity in ('epic', 'legendary') then v_rare := v_rare + 1; end if;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null and v_kind in ('material', 'goods') then
      select * into v_def from aotd.item_defs where id = coalesce(v_d ->> 'id', v_d ->> 'def') and kind = v_kind;
      v_qty := least(greatest(coalesce((v_d ->> 'qty')::int, 1), 1), case when v_kind = 'goods' then 10 else 4 end);
      if v_def.id is null then v_why := 'unknown item';
      elsif v_def.source in ('vendor', 'craft') or v_def.use = 'reagent' then v_why := 'that does not drop';
      elsif v_def.source = 'fishing' then v_why := 'fish are caught (catch_fish), not looted';
      elsif v_def.source = 'livestock' then v_why := 'that comes from the animals in your yard (farm_collect), not looted';
      elsif coalesce(v_def.tier, 0) > aotd.tier_of(v_c.level) + 1 then v_why := 'too high a tier';
      elsif v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then
        v_req := greatest(0, (coalesce(v_def.tier, 1) - 1) * 60);
        v_prof := v_def.source;
        if v_prof = 'lumberjacking' and coalesce(aotd.skill_of(v_c.id, v_prof), -1) < v_req
           and extract(epoch from now()) < coalesce(aotd.cfg('wood_grace_until'), 0) then v_prof := 'herbalism'; end if;
        if coalesce(aotd.skill_of(v_c.id, v_prof), -1) < v_req then v_why := 'needs ' || v_def.source || ' ' || v_req; end if;
      end if;
      if v_why is null then
        begin
          perform aotd.give_stack(v_c.id, v_def.id, v_qty);
          if v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then perform aotd.gather_skill_up(v_c.id, v_prof, v_req); end if;
          v_granted := v_granted || jsonb_build_array(jsonb_build_object('kind', v_kind, 'id', v_def.id, 'qty', v_qty));
          v_n := v_n + 1;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null then v_why := 'unknown kind';
    end if;
    if v_why is not null then v_refused := v_refused || jsonb_build_array(jsonb_build_object('drop', v_d, 'why', v_why)); end if;
  end loop;
  perform set_config('aotd.looter', '', true);

  update aotd.characters
     set gold = least(gold + v_gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp)), loot_claimed_at = now()
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('items', v_granted, 'refused', v_refused, 'gold', v_gold, 'xp', v_xp,
                            'character', aotd.char_json(v_c));
end;
$$;
