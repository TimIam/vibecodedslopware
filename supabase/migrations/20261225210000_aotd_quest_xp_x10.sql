-- Aisle of the Damned: quests pay ten times the XP (Tim, 2026-12-25: "The quests need to give like 10 times as much
-- experience"). xp_mult is read by aotd.turn_in_quest and nothing else; it is js/world.js XP_MULT x QUEST_XP_MULT.
-- Kills and work keep their XP. Safe to run again.
insert into aotd.config (key, value) values ('xp_mult', '12'::jsonb)
on conflict (key) do update set value = excluded.value;
