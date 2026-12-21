-- Aisle of the Damned: quest XP 20% higher (Tim, 2026-12-21: "Kill exp and quest xp should be 20% higher").
-- Kill XP is worked out by the client (js/world.js xpForKill, now x XP_MULT) and only capped here by claim_loot's
-- budget, which has room. Quest XP is paid here, so turn_in_quest multiplies what a quest row pays (its xp plus
-- its xp_pct of a level) by config xp_mult, the same sum js/world.js questPay and js/net.js turn_in_quest make.
-- The quest rows keep their base values. Safe to run again.

insert into aotd.config (key, value) values ('xp_mult', '1.2'::jsonb)   -- js/world.js XP_MULT
on conflict (key) do update set value = excluded.value;

create or replace function aotd.turn_in_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress; v_xp bigint; v_tok text; v_new aotd.items; v_g jsonb;
  v_minted jsonb := '[]'::jsonb; v_unlocks jsonb := '[]'::jsonb;
begin
  select * into v_q from aotd.quests where id = p_quest;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = p_quest for update;
  if v_q.id is null or v_p.state is distinct from 'active' then raise exception 'that quest is not active' using errcode = 'PT404'; end if;
  if v_p.accepted_at > now() - make_interval(secs => v_q.min_secs) then raise exception 'not done yet' using errcode = 'PT429'; end if;
  v_xp := aotd.jround((v_q.xp + aotd.jround(v_q.xp_pct::float8 / 100 * aotd.xp_to_level(v_c.level)))::float8
                      * coalesce(aotd.cfg('xp_mult')::float8, 1));

  foreach v_tok in array v_q.reward_items loop
    if left(v_tok, 3) = 'qi_' or exists (select 1 from aotd.legendaries l where l.id = v_tok and l.base is null) then
      insert into aotd.unlocks (character_id, id) values (v_c.id, v_tok) on conflict do nothing;
      v_unlocks := v_unlocks || to_jsonb(v_tok);
    else
      if exists (select 1 from aotd.legendaries l where l.id = v_tok) then v_new := aotd.reward_legendary(v_c.id, v_tok);
      else v_new := aotd.reward_gear(v_c.id, v_tok);
      end if;
      if v_new.id is not null then v_minted := v_minted || jsonb_build_array(aotd.item_json(v_new)); end if;
    end if;
  end loop;
  for v_g in select value from jsonb_array_elements(v_q.reward_goods) loop
    perform aotd.give_stack(v_c.id, v_g ->> 0, (v_g ->> 1)::int);
  end loop;

  update aotd.quest_progress set state = 'done', completed_at = now(), times_completed = times_completed + 1
   where character_id = v_c.id and quest_id = p_quest;
  update aotd.characters set gold = least(gold + v_q.gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp))
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('gold', v_q.gold, 'xp', v_xp, 'items', to_jsonb(v_q.reward_items), 'minted', v_minted,
                            'unlocks', v_unlocks, 'goods', v_q.reward_goods, 'title', v_q.reward_title,
                            'character', aotd.char_json(v_c));
end;
$$;
