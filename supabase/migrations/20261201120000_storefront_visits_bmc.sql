-- Storefront analytics: site visits and Buy Me a Coffee.
--
--   * page_view: a third first-party event, counted once per visitor per page per day with the same
--     HMAC visitor key as downloads (and deleted the same way). Pages are `site_page` listings,
--     one per page the site serves, keyed by its path ("/", "/bear-run/").
--   * bmc: Buy Me a Coffee, synced from its read-only API. Per day: `supporters` (one-time supports
--     and Extras purchases, refunds and revocations left out), `members_new` (memberships started),
--     and revenue_gross per currency. No supporter name, email or message is stored.
--
-- Only widens check constraints; no data changes. forageAIv2 applies migrations one at a time:
-- apply this file on its own (never `supabase db push`).

alter table storefront.listings drop constraint listings_platform_check;
alter table storefront.listings add constraint listings_platform_check
  check (platform in ('site', 'itch', 'steam', 'epic', 'curseforge', 'github', 'bmc'));

alter table storefront.listings drop constraint listings_kind_check;
alter table storefront.listings add constraint listings_kind_check
  check (kind in ('site_asset', 'site_page', 'itch_game', 'steam_app', 'steam_package', 'epic_product',
                  'curseforge_project', 'github_asset', 'store_page', 'bmc_account'));

alter table storefront.first_party_events drop constraint first_party_events_kind_check;
alter table storefront.first_party_events add constraint first_party_events_kind_check
  check (kind in ('site_download', 'outbound_click', 'page_view'));

alter table storefront.first_party_daily drop constraint first_party_daily_kind_check;
alter table storefront.first_party_daily add constraint first_party_daily_kind_check
  check (kind in ('site_download', 'outbound_click', 'page_view'));

alter table storefront.sync_runs drop constraint sync_runs_source_check;
alter table storefront.sync_runs add constraint sync_runs_source_check
  check (source in ('itch', 'steam', 'curseforge', 'github', 'bmc', 'fixture'));

alter table storefront.metrics drop constraint metrics_metric_check;
alter table storefront.metrics add constraint metrics_metric_check
  check (metric in ('sales_units', 'refund_units', 'free_claims', 'store_downloads', 'key_activations', 'views',
                    'supporters', 'members_new', 'revenue_gross', 'revenue_net', 'earnings'));

alter table storefront.metrics drop constraint metrics_source_check;
alter table storefront.metrics add constraint metrics_source_check
  check (source in ('itch', 'steam', 'curseforge', 'github', 'bmc', 'fixture', 'epic_import', 'manual_import'));

alter table storefront.source_state drop constraint source_state_source_check;
alter table storefront.source_state add constraint source_state_source_check
  check (source in ('itch', 'steam', 'curseforge', 'github', 'bmc', 'fixture', 'epic_import', 'manual_import'));
