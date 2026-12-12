-- Two-step sign-in status for the administrator's list (Admin → Two-step sign-in). Admin only.
create or replace function admin_mfa_status()
returns table (profile_id uuid, full_name text, role text, level int, staff_group text, home_id uuid, factors int, last_added timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if coalesce(app_role()::text, '') <> 'admin' then raise exception 'Administrator only.'; end if;
  return query
  select p.id, p.full_name, p.role::text, p.level::int, p.staff_group::text, p.home_id,
         (select count(*)::int from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'),
         (select max(f.created_at) from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified')
    from profiles p where p.active and p.role::text <> 'family' order by p.level desc nulls last, p.full_name;
end $$;
revoke execute on function admin_mfa_status() from public, anon;
grant execute on function admin_mfa_status() to authenticated;
