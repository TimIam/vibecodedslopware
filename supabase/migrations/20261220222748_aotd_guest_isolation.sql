-- Guests have the authenticated role. Keep them out of the legacy application's
-- tables without changing its permissive policies or permanent users' access.
do $aotd$
declare t text;
begin
  foreach t in array array[
    'regions', 'species_phenology', 'daily_conditions', 'daily_scores',
    'burn_sites', 'burn_site_daily', 'species', 'user_profiles', 'campgrounds',
    'pipeline_alerts', 'burn_severity_zones', 'user_pins', 'codex_species',
    'user_codex_entries', 'user_inat_imports', 'trip_plan_usage'
  ] loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    if not exists (select from pg_policies where schemaname = 'public' and tablename = t
                   and policyname = 'aotd_exclude_guest_sessions') then
      execute format($policy$
        create policy aotd_exclude_guest_sessions on public.%I
        as restrictive for all to authenticated
        using (coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
        with check (coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
      $policy$, t);
    end if;
  end loop;
  if to_regprocedure('public.handle_new_user()') is not null then
    revoke execute on function public.handle_new_user() from public, anon, authenticated;
  end if;
end
$aotd$;
notify pgrst, 'reload schema';
