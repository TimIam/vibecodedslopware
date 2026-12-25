-- Aisle of the Damned: quest XP goes by the player's level (Tim, 2026-12-25: "quests need to give exp relational to
-- the players level"). The notice-board quests ('leveling') paid a flat 2% or so of the quest's own level; now they pay
-- a percent of the level the character is in, as the story always has (js/world.js QUEST_XP_PCT), and a quest outgrown
-- by more than five levels fades a tenth a level to a quarter (QUEST_FADE). Repeatable and daily work still pays none.
-- turn_in_quest is 20261221150000_aotd_xp_mult.sql's with the v_fade lines; it keeps its grants. Safe to run again.

update aotd.quests set xp = 0, xp_pct = 7 where line_kind = 'leveling' and id in (
  'q_thyme_for_the_herb_loaf', 'q_flour_to_puffbottom', 'q_mossbark', 'q_spore_flour_for_millbrook', 'q_tin_for_the_terraces',
  'q_springs_to_snoutholt', 'q_copper_seam', 'q_truffles_for_switchback', 'q_pine_for_the_pier', 'q_nectar_for_millbrook');
update aotd.quests set xp = 0, xp_pct = 8 where line_kind = 'leveling' and id in (
  'q_weevils_in_the_rye', 'q_eggs_for_the_ovens', 'q_crumbs_everywhere', 'q_stuffing_the_scarecrows', 'q_slime_in_the_millrace',
  'q_sweetening_the_flour', 'q_coyote_count', 'q_grain_thieves', 'q_hollow_eyes', 'q_the_murder_on_the_ridge',
  'q_bad_moon_rising', 'q_ticks_in_the_nursery', 'q_sporelings_who_wandered_off', 'q_wings_for_the_window',
  'q_crawlers_in_the_mulch', 'q_stalked', 'q_weavers_in_the_thicket', 'q_briar_wolves', 'q_shamblers', 'q_the_rotcap_heresy',
  'q_bat_wings_by_the_tray', 'q_rust_mites', 'q_springs_from_the_bats', 'q_rust_never_sleeps', 'q_imps_in_the_spanners',
  'q_wolves_on_the_line', 'q_crate_expectations', 'q_hornet_nest', 'q_ore_thieves', 'q_screechers', 'q_stop_digging',
  'q_lights_out_in_the_shafts', 'q_nibblers', 'q_jerky_season', 'q_jackals_at_the_caravan', 'q_thistle_turnips',
  'q_truffle_season', 'q_barrow_spiders', 'q_dug_too_deep', 'q_poachers', 'q_razorhogs', 'q_dust_in_the_wind',
  'q_raider_tax', 'q_crabs_with_opinions', 'q_oil_from_the_moths', 'q_tidepool_trouble', 'q_reed_imps',
  'q_moths_at_the_window', 'q_gulls', 'q_sprite_silk', 'q_the_drowned_crew', 'q_barnacle_brutes', 'q_eels_in_the_light',
  'q_smuggler_s_moon', 'q_grouse_on_the_road', 'q_middling_honey', 'q_uncounted', 'q_down_the_cellar_stairs',
  'q_grey_hounds', 'q_marked_down', 'q_pickpockets_of_the_marches', 'q_bring_back_the_farmhands', 'q_highwaymen',
  'q_not_a_real_wagon', 'q_road_wolves', 'q_scuttlers', 'q_final_offer', 'q_salt_dust', 'q_wilted_treants',
  'q_hard_cider', 'q_orchard_ghouls', 'q_fruitbats', 'q_frostlings', 'q_rimefangs', 'q_hoarfrost', 'q_yeti_cream',
  'q_the_coldchain_cult', 'q_snowpack', 'q_permafrost', 'q_peak_yetis', 'q_audited', 'q_rime_drakes', 'q_security_detail',
  'q_bad_dog', 'q_nobody_driving', 'q_overstocked', 'q_put_out_the_fire', 'q_dust_bunnies', 'q_closed_for_business',
  'q_scavengers', 'q_eels_by_the_bucket', 'q_wisps_in_the_mire', 'q_discount_ghouls', 'q_outlet_imps', 'q_peppers_from_the_fire',
  'q_slagforged', 'q_shades', 'q_shrinkage', 'q_unclaimed', 'q_crater_glass', 'q_grimstock_ghouls', 'q_drakes_in_the_slag',
  'q_the_mother_below', 'q_the_night_shift');
update aotd.quests set xp = 0, xp_pct = 14 where line_kind = 'leveling' and id in (
  'q_the_grain_bin_king', 'q_wanted_hogshead', 'q_court_adjourned', 'q_grandmother_morel_won_t_wake_up',
  'q_old_puffbelly', 'q_the_sludgemother', 'q_foreman_clank_s_last_shift', 'q_clear_the_rockslide', 'q_boilerheart',
  'q_old_scarback', 'q_put_the_warden_to_rest', 'q_gutgrin_s_fall', 'q_captain_pinchley', 'q_lady_thistlewick_s_garden',
  'q_the_brinewyrm_calf', 'q_bailiff_hollowcoat', 'q_duchess_overcharge', 'q_the_lowball', 'q_old_wormwood',
  'q_glacius_the_unthawed', 'q_brrrtha', 'q_the_cold_storage_sentinel', 'q_site_foreman_grist', 'q_the_last_customer',
  'q_the_half_off_hag', 'q_furnace_matron_kessa');

create or replace function aotd.turn_in_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress; v_xp bigint; v_fade int; v_tok text; v_new aotd.items; v_g jsonb;
  v_minted jsonb := '[]'::jsonb; v_unlocks jsonb := '[]'::jsonb;
begin
  select * into v_q from aotd.quests where id = p_quest;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = p_quest for update;
  if v_q.id is null or v_p.state is distinct from 'active' then raise exception 'that quest is not active' using errcode = 'PT404'; end if;
  if v_p.accepted_at > now() - make_interval(secs => v_q.min_secs) then raise exception 'not done yet' using errcode = 'PT429'; end if;
  v_fade := case when v_q.line_kind = 'leveling' then greatest(25, 100 - 10 * greatest(0, v_c.level - v_q.min_level - 5)) else 100 end;
  v_xp := aotd.jround((v_q.xp + aotd.jround((v_q.xp_pct * v_fade * aotd.xp_to_level(v_c.level))::float8 / 10000))::float8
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
