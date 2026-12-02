-- 📞 On-call schedule (Dec 2, 2026): who is the manager on call, by house (or for all houses), primary and backup.
-- Staff see "On call now" with a call button. Whoever is on call is added to house_leaders(), so every alert that
-- goes to a house's leaders (SOS, missing youth, incidents, running late, sick calls, permissions…) reaches them.
-- Safe to run again.

create table if not exists public.on_call (
  id uuid primary key default gen_random_uuid(),
  home_id uuid references public.homes(id) on delete cascade,      -- null = all houses
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'primary' check (role in ('primary', 'backup')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text,
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at <= starts_at + interval '31 days')
);
create index if not exists on_call_time on public.on_call (starts_at, ends_at);
alter table public.on_call enable row level security;

-- Who may change the schedule: directors and the Administrator (any house or all houses); a Program Manager for
-- the houses they manage.
create or replace function public.can_manage_on_call(p_home uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_role()::text = 'admin', false)
      or (coalesce(app_level(), 0) >= 4 and coalesce(app_group(), '') = '')
      or (coalesce(app_level(), 0) = 3 and coalesce(app_group(), '') = '' and p_home is not null
          and (p_home = app_home() or exists (select 1 from manager_homes m where m.profile_id = auth.uid() and m.home_id = p_home)));
$$;
revoke all on function public.can_manage_on_call(uuid) from public, anon;
grant execute on function public.can_manage_on_call(uuid) to authenticated;

drop policy if exists on_call_read on public.on_call;
create policy on_call_read on public.on_call for select to authenticated
  using (app_role()::text in ('admin', 'manager', 'staff'));
drop policy if exists on_call_write on public.on_call;
create policy on_call_write on public.on_call for all to authenticated
  using (can_manage_on_call(home_id)) with check (can_manage_on_call(home_id));
revoke all on public.on_call from anon;
grant select, insert, update, delete on public.on_call to authenticated;

-- Who is on call for a house right now (house-specific first, then all-houses; primary before backup).
create or replace function public.on_call_now(p_home uuid)
returns table (profile_id uuid, full_name text, phone text, role text, ends_at timestamptz, all_houses boolean)
language sql stable security definer set search_path = public as $$
  select o.profile_id, p.full_name, p.phone, o.role, o.ends_at, o.home_id is null
    from on_call o join profiles p on p.id = o.profile_id
   where now() >= o.starts_at and now() < o.ends_at and p.active
     and (o.home_id = p_home or o.home_id is null)
   order by (o.home_id is null), (o.role <> 'primary'), o.starts_at;
$$;
revoke all on function public.on_call_now(uuid) from public, anon;
grant execute on function public.on_call_now(uuid) to authenticated;

-- house_leaders(): the house's PC and PM (or the Director of Operations), plus whoever is on call right now.
create or replace function public.house_leaders(p_home uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  with pms as (
    select id from profiles where active and staff_group is null and level = 3 and home_id = p_home
    union
    select m.profile_id from manager_homes m join profiles p on p.id = m.profile_id where m.home_id = p_home and p.active and p.level = 3
  )
  select id from profiles where active and staff_group is null and level = 2 and home_id = p_home
  union
  select id from pms
  union
  select id from profiles where active and staff_group is null and level = 4 and not exists (select 1 from pms)
  union
  select o.profile_id from on_call o join profiles p on p.id = o.profile_id
   where p.active and now() >= o.starts_at and now() < o.ends_at and (o.home_id = p_home or o.home_id is null);
$$;

revoke all on public.on_call from anon;

-- The schedule with names and phones (staff can't read every profile, but they need to know who to call).
create or replace function public.on_call_schedule(p_from timestamptz, p_to timestamptz)
returns table (id uuid, home_id uuid, profile_id uuid, role text, starts_at timestamptz, ends_at timestamptz, note text, full_name text, phone text)
language sql stable security definer set search_path = public as $$
  select o.id, o.home_id, o.profile_id, o.role, o.starts_at, o.ends_at, o.note, p.full_name, p.phone
    from on_call o join profiles p on p.id = o.profile_id
   where app_role()::text in ('admin', 'manager', 'staff') and o.ends_at >= p_from and o.starts_at <= p_to
   order by o.starts_at, (o.role <> 'primary');
$$;
revoke all on function public.on_call_schedule(timestamptz, timestamptz) from public, anon;
grant execute on function public.on_call_schedule(timestamptz, timestamptz) to authenticated;
