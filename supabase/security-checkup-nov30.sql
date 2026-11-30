-- Security check-up, Nov 30 2026 (after Impact Score, Letters, house alerts and offer Schedule 3).
-- Supabase security scan on the live database: everything flagged on Nov 20 is unchanged and intended
-- (signed-in helpers, public forms with email codes, 5 server-only tables, pg_net, leaked-password setting).
-- Three new functions could be called by someone not signed in; closed here (applied to live and test).
revoke execute on function public.can_issue_letters() from public, anon;
grant execute on function public.can_issue_letters() to authenticated;
revoke execute on function public.can_rate_impact(uuid) from public, anon;
grant execute on function public.can_rate_impact(uuid) to authenticated;
revoke execute on function public.offer_set_charter() from public, anon, authenticated;   -- trigger only
