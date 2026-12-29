-- The Bouncer learns Bum Rush at 10 and Escort Out at 15 (they changed places, js/classes.js). The server keeps the level of
-- a dash in the movement check, so that one number changes. Patched in place, so nothing else in that function can change.
do $patch$
declare
  body text := pg_get_functiondef((select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='aotd' and p.proname='apply_field_move'));
  was constant text := '(''bouncer'',''bum_rush'',15,';
  is_now constant text := '(''bouncer'',''bum_rush'',10,';
begin
  if strpos(body,is_now)>0 then return; end if;
  if array_length(string_to_array(body,was),1) is distinct from 2 then
    raise exception 'apply_field_move has changed: set the level of bum_rush to 10 in its dash list by hand';
  end if;
  execute replace(body,was,is_now);
end;
$patch$;
