-- 🏖 Youth away (Dec 4, 2026). Safe to run again.
-- Log when a youth / adult is away from the house (family visit, respite or camp, hospital, other) with the day they
-- leave and the day they are back. The portal then compares the staff booked on each shift with the staff needed for
-- the youth who are actually home, and suggests what to do with the extra staff (youth-away duties, cover an open
-- shift elsewhere, or cancel a relief shift at least 24 hours ahead). A missing youth is NOT "away": staffing stays.
-- Reference: MCFD funding is capacity-based and continues during short absences (SHSS FAQ 4.1; RC term sheet: some
-- program costs stop only after 90 days vacant). CLBC: absences over 30 days must be reported.

create table if not exists resident_away (
  id               uuid primary key default gen_random_uuid(),
  resident_id      uuid not null references residents on delete cascade,
  home_id          uuid references homes,
  away_from        date not null,
  back_on          date not null,
  reason           text not null check (reason in ('Family or home visit', 'Respite or camp', 'Hospital', 'Other')),
  staff_with_youth boolean not null default false,   -- e.g. a staff member stays with the youth in hospital
  notes            text check (char_length(notes) <= 500),
  created_by       uuid references profiles default auth.uid(),
  created_at       timestamptz not null default now(),
  cancelled_at     timestamptz,
  check (back_on > away_from)
);
create index if not exists resident_away_home on resident_away (home_id, away_from, back_on) where cancelled_at is null;
alter table resident_away enable row level security;
drop policy if exists resident_away_read on resident_away;
create policy resident_away_read on resident_away for select to authenticated using (app_scope_home('ind', home_id));
drop policy if exists resident_away_add on resident_away;
create policy resident_away_add on resident_away for insert to authenticated with check (ind_write(resident_home(resident_id)));
drop policy if exists resident_away_change on resident_away;
create policy resident_away_change on resident_away for update to authenticated
  using (created_by = auth.uid() or ind_manage(home_id) or app_role() = 'admin' or (ind_write(home_id) and coalesce(app_level(), 0) >= 2 and app_group() is null));

-- Fill in the house, check the dates, and tell the house leaders.
create or replace function resident_away_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text; who text; pid uuid; adm date;
begin
  select home_id, admission_date, concat_ws(' ', coalesce(preferred_name, first_name), nullif(left(coalesce(last_name, ''), 1), '') || '.')
    into new.home_id, adm, nm from residents where id = new.resident_id;
  if tg_op = 'INSERT' then
    if new.back_on - new.away_from > 92 then raise exception 'An away of more than 3 months is a discharge or a vacancy: talk to the Program Manager.'; end if;
    if exists (select 1 from resident_away a where a.resident_id = new.resident_id and a.cancelled_at is null
               and a.away_from < new.back_on and new.away_from < a.back_on) then
      raise exception 'This youth already has an away that overlaps those dates.';
    end if;
    select full_name into who from profiles where id = auth.uid();
    for pid in select x from house_leaders(new.home_id) x where x is distinct from auth.uid() loop
      perform notify(pid, '🏖 Away: ' || coalesce(nm, 'a youth') || ' · ' || to_char(new.away_from, 'Dy Mon DD') || ' – back ' || to_char(new.back_on, 'Dy Mon DD'),
        new.reason || coalesce(' · logged by ' || who, '') || '. Check the staffing for those days: extra staff can do youth-away duties or cover another house.',
        '/away?home=' || new.home_id, 'away:' || new.id || ':' || pid);
    end loop;
    if new.back_on - new.away_from > 30 then
      for pid in select x from house_leaders(new.home_id) x loop
        perform notify(pid, '📣 Away more than 30 days: ' || coalesce(nm, 'a youth'),
          'CLBC must be told about absences over 30 days, and MCFD funding for a bed vacant over 90 days changes. Contact the contract manager.',
          '/away?home=' || new.home_id, 'away30:' || new.id || ':' || pid);
      end loop;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists resident_away_rules on resident_away;
create trigger resident_away_rules before insert or update on resident_away for each row execute function resident_away_rules();

-- Staffing check: for each day and shift, how many youth live here, how many are away, how many are home,
-- how many staff are booked, the house's usual number, and a suggested number for the youth who are home.
-- Away counts from the day they leave up to (not including) the day they are back. Missing youth stay "home".
create or replace function away_staffing(p_home uuid, p_from date, p_to date)
returns table (day date, shift text, residents int, away int, home_now int, booked int, usual int, suggested int)
language sql stable security definer set search_path = public as $$
  with days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
  kinds as (select * from (values ('Day', 1), ('Evening', 2), ('Night', 3)) k(shift, ord)),
  h as (select staff_day, staff_evening, staff_night from homes where id = p_home)
  select dd.day, k.shift,
    r.n::int, a.n::int, greatest(r.n - a.n, 0)::int, b.n::int,
    (case k.shift when 'Day' then h.staff_day when 'Evening' then h.staff_evening else h.staff_night end)::int as usual,
    (case when greatest(r.n - a.n, 0) = 0 then 0
          when a.n = 0 then case k.shift when 'Day' then h.staff_day when 'Evening' then h.staff_evening else h.staff_night end
          else least(case k.shift when 'Day' then h.staff_day when 'Evening' then h.staff_evening else h.staff_night end, greatest(r.n - a.n, 1)) end)::int
  from days dd cross join kinds k cross join h
  cross join lateral (select count(*) n from residents x where x.home_id = p_home and coalesce(x.admission_date, dd.day) <= dd.day
                        and (x.discharge_date is null or x.discharge_date > dd.day)) r
  cross join lateral (select count(*) n from resident_away w where w.home_id = p_home and w.cancelled_at is null
                        and dd.day >= w.away_from and dd.day < w.back_on) a
  cross join lateral (select count(*) n from shifts s where s.home_id = p_home and s.shift_date = dd.day and s.profile_id is not null
                        and case k.shift when 'Day' then s.start_time >= '05:00' and s.start_time < '12:00'
                                         when 'Evening' then s.start_time >= '12:00' and s.start_time < '20:00' and s.end_time > '20:00'
                                         else s.start_time >= '20:00' or s.start_time < '05:00' end) b
  where app_scope_home('ind', p_home) or app_role() = 'admin'
  order by dd.day, k.ord;
$$;
grant execute on function away_staffing(uuid, date, date) to authenticated;

select 'youth away ready' as result;
