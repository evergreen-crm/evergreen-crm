-- 🔁 Who covers a role's duties (Dec 4, 2026). Safe to run again.
-- Duties already move UP when a role is empty (duty_holder_at_level picks the lowest level at or above the role,
-- so with no Director of Operations or Executive Director the CEO gets those duties). This adds:
--  1. Cover with dates: "Program Coordinator duties at Cedar House → Pat, Dec 10 – Jan 5 (leave)". Open tasks of the
--     person on leave move to the person covering; new tasks go to them until the end date.
--  2. Automatic leave cover: if the person who would get a duty has approved time off today, it goes to the next
--     person up (the lowest level above that role), so nothing waits for someone who is away.
--  3. duty_who(): who gets each role's duties now and why, for the "Who covers what" page and My duty calendar.

create table if not exists duty_covers (
  id          uuid primary key default gen_random_uuid(),
  owner_role  text not null,
  home_id     uuid references homes,            -- empty = for every house / the whole organization
  covered_by  uuid not null references profiles,
  instead_of  uuid references profiles,         -- the person away (their open tasks move)
  starts_on   date not null default current_date,
  ends_on     date,                              -- empty = until removed (a vacant role)
  reason      text check (char_length(reason) <= 300),
  created_by  uuid references profiles default auth.uid(),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  check (ends_on is null or ends_on >= starts_on)
);
alter table duty_covers enable row level security;
drop policy if exists duty_covers_read on duty_covers;
create policy duty_covers_read on duty_covers for select to authenticated using (coalesce(app_level(), 0) >= 2 or app_role() = 'admin' or covered_by = auth.uid());
drop policy if exists duty_covers_write on duty_covers;
create policy duty_covers_write on duty_covers for all to authenticated
  using (app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and coalesce(app_group(), '') = ''))
  with check (app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and coalesce(app_group(), '') = ''));

create or replace function duty_on_leave(p uuid, d date default current_date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from time_off_requests t where t.profile_id = p and t.status = 'Approved' and d between t.start_date and t.end_date);
$$;

-- The old lookup (named holder → position → HR/Payroll group → access level), kept as the base.
create or replace function public.duty_owner_base(p_role text, p_home uuid)
returns uuid language sql stable set search_path = public as $$
  select coalesce(
    (select profile_id from public.duty_role_holders where owner_role = p_role and home_id = p_home limit 1),
    (select profile_id from public.duty_role_holders where owner_role = p_role and home_id is null limit 1),
    (select sd.profile_id from public.staff_details sd
       join public.profiles p on p.id = sd.profile_id
       left join public.pay_rates pr on pr.position = sd.position
       join public.duty_role_levels k on k.owner_role = p_role and k.position_key is not null
      where p.active and (pr.position_key = k.position_key or k.position_key = any(sd.also_roles))
      order by (p_home is not null and (p.home_id = p_home or exists (select 1 from public.manager_homes mh where mh.profile_id = p.id and mh.home_id = p_home))) desc, p.created_at
      limit 1),
    (select p.id from public.profiles p where p.active and p.staff_group = case p_role when 'hr' then 'hr' when 'payroll' then 'payroll' end
      order by p.created_at limit 1),
    public.duty_holder_at_level(coalesce((select level from public.duty_role_levels where owner_role = p_role), 3), p_home))
$$;

-- Cover first (this house, then everywhere), then the base; if that person is on approved leave today, the next one up.
create or replace function public.duty_owner(p_role text, p_home uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid; lvl int;
begin
  select covered_by into v from duty_covers c join profiles p on p.id = c.covered_by and p.active
   where c.owner_role = p_role and c.ended_at is null and c.starts_on <= current_date and (c.ends_on is null or c.ends_on >= current_date)
     and (c.home_id = p_home or c.home_id is null)
   order by (c.home_id is not null) desc, c.created_at desc limit 1;
  if v is not null then return v; end if;
  v := duty_owner_base(p_role, p_home);
  if v is not null and duty_on_leave(v) then
    select level into lvl from profiles where id = v;
    return coalesce(duty_holder_at_level(greatest(coalesce(lvl, 1), coalesce((select level from duty_role_levels where owner_role = p_role), 3)) + 1, p_home), v);
  end if;
  return v;
end $$;

-- Who gets this role's duties now, and why (for the screens).
create or replace function duty_who(p_role text, p_home uuid)
returns table (profile_id uuid, full_name text, how text, cover_id uuid, ends_on date)
language plpgsql stable security definer set search_path = public as $$
declare c duty_covers; base uuid; lvl int; nm text; k duty_role_levels; holds boolean;
begin
  select dc.* into c from duty_covers dc join profiles p on p.id = dc.covered_by and p.active
   where dc.owner_role = p_role and dc.ended_at is null and dc.starts_on <= current_date and (dc.ends_on is null or dc.ends_on >= current_date)
     and (dc.home_id = p_home or dc.home_id is null)
   order by (dc.home_id is not null) desc, dc.created_at desc limit 1;
  if c.id is not null then
    return query select c.covered_by, (select x.full_name from profiles x where x.id = c.covered_by),
      'Covering' || coalesce(' for ' || (select x.full_name from profiles x where x.id = c.instead_of), '') || coalesce(' (' || c.reason || ')', ''), c.id, c.ends_on;
    return;
  end if;
  base := duty_owner_base(p_role, p_home);
  if base is null then return query select null::uuid, null::text, 'Nobody yet — the Administrator gets these', null::uuid, null::date; return; end if;
  select x.level, x.full_name into lvl, nm from profiles x where x.id = base;
  if duty_on_leave(base) then
    return query select duty_owner(p_role, p_home), (select x.full_name from profiles x where x.id = duty_owner(p_role, p_home)),
      nm || ' is on leave today, so the next person up', null::uuid, null::date;
    return;
  end if;
  select * into k from duty_role_levels where owner_role = p_role;
  holds := exists (select 1 from duty_role_holders h where h.owner_role = p_role and h.profile_id = base)
    or (p_role in ('hr', 'payroll') and (select staff_group from profiles where id = base) = p_role)
    or (k.position_key is not null and exists (select 1 from staff_details sd left join pay_rates pr on pr.position = sd.position
          where sd.profile_id = base and (pr.position_key = k.position_key or k.position_key = any(sd.also_roles))))
    or (lvl = coalesce(k.level, 3) and coalesce(k.level, 3) < 8 and coalesce((select staff_group from profiles where id = base), '') = '');
  return query select base, nm,
    case when exists (select 1 from duty_role_holders h where h.owner_role = p_role and h.profile_id = base) then 'Named for this role'
         when holds then 'Holds this role'
         else 'Role is empty, so the next level up' end, null::uuid, null::date;
end $$;
grant execute on function duty_who(text, uuid) to authenticated;

-- A new cover: move the open tasks of the person away to the person covering, and tell both.
create or replace function duty_cover_start() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int := 0; rname text;
begin
  rname := initcap(replace(new.owner_role, '_', ' '));
  if new.instead_of is not null and new.starts_on <= current_date then
    update action_items a set owner_id = new.covered_by
     where a.owner_id = new.instead_of and a.status in ('Open', 'In progress') and a.duty_id in (select id from duties where owner_role = new.owner_role)
       and (new.home_id is null or a.home_id = new.home_id);
    get diagnostics n = row_count;
  end if;
  perform notify(new.covered_by, '🔁 You are covering: ' || rname || ' duties',
    to_char(new.starts_on, 'Mon DD') || coalesce(' – ' || to_char(new.ends_on, 'Mon DD'), ' until further notice')
      || coalesce('. Reason: ' || new.reason, '') || case when n > 0 then '. ' || n || ' open task(s) moved to you.' else '.' end,
    '/my-duties?role=' || new.owner_role, 'cover:' || new.id);
  return new;
end $$;
drop trigger if exists duty_covers_start on duty_covers;
create trigger duty_covers_start after insert on duty_covers for each row execute function duty_cover_start();

select 'duty cover ready' as result;
