-- 🏖 Youth-away duties and relief release (Dec 5, 2026). Run after youth-away.sql. Safe to run again.
-- 1. When a staff member's shift checklist opens on a shift where no youth are home, or more staff are booked than
--    the youth at home need, a "Youth-away duties" section is added automatically:
--      • training first: a certificate of theirs expiring within 60 days (else one Academy course from their plan);
--      • 2 or 3 house jobs, the ones not done for the longest time at this house (so the same jobs don't repeat);
--    and they must write what they did before they can sign. Staff can also add the section themselves
--    (for example when a youth leaves part-way through a shift).
-- 2. Relief (Casual) shifts that are no longer needed while youth are away and start more than 24 hours from now
--    are offered to the Program Coordinator / Manager to release with one tap. The relief worker is told at once.
--    Full-time and part-time shifts are never released. Releases are recorded.

alter table shift_checklists add column if not exists away_mode boolean not null default false;
alter table shift_checklists add column if not exists away_note text check (char_length(away_note) <= 1000);

-- The house jobs that rotate (code, area, text).
create table if not exists away_duty_pool (
  code text primary key,
  area text not null,
  item text not null,
  sort int not null
);
insert into away_duty_pool (code, area, item, sort) values
  ('AW-DOC',    'Records',  'Documentation catch-up: unsigned daily notes, incident follow-ups, shift log', 10),
  ('AW-FILE',   'Records',  'File check for each youth: consents, requirements and plan dates up to date (list what is missing)', 20),
  ('AW-PLAN',   'Records',  'Care plan and behaviour support notes: write updates for the Program Coordinator to review', 30),
  ('AW-ROOMS',  'Cleaning', 'Deep clean: bedrooms (only with the youth''s permission), closets, under beds, windows', 40),
  ('AW-KITCH',  'Cleaning', 'Deep clean: kitchen cupboards, fridge, freezer, oven; throw out expired food', 50),
  ('AW-BATH',   'Cleaning', 'Deep clean: bathrooms, grout, vents, shower curtains and mats', 60),
  ('AW-SAFE',   'Safety',   'House safety: smoke and CO alarms tested, first aid kit and naloxone checked, exits clear', 70),
  ('AW-REPAIR', 'House',    'Repairs walk-through: list anything broken or worn in the shift log', 80),
  ('AW-STOCK',  'House',    'Restock supplies and plan meals and groceries for the youth''s return', 90),
  ('AW-RETURN', 'Care',     'Get ready for the return: rooms ready, school items, medications counted, activities planned', 100),
  ('AW-OUT',    'House',    'Outside and vehicle: yard tidy, garbage area, vehicle clean, fuel and tire check', 110)
on conflict (code) do update set area = excluded.area, item = excluded.item, sort = excluded.sort;
alter table away_duty_pool enable row level security;
drop policy if exists away_duty_pool_read on away_duty_pool;
create policy away_duty_pool_read on away_duty_pool for select to authenticated using (true);

-- Youth home and staff booked for one shift (no screen permission check: used inside the checklist functions).
create or replace function away_shift_state(p_home uuid, p_day date, p_shift text, out home_now int, out away int, out booked int, out suggested int)
language sql stable security definer set search_path = public as $$
  with h as (select staff_day, staff_evening, staff_night from homes where id = p_home),
  r as (select count(*)::int n from residents x where x.home_id = p_home and coalesce(x.admission_date, p_day) <= p_day and (x.discharge_date is null or x.discharge_date > p_day)),
  a as (select count(*)::int n from resident_away w where w.home_id = p_home and w.cancelled_at is null and p_day >= w.away_from and p_day < w.back_on),
  b as (select count(*)::int n from shifts s where s.home_id = p_home and s.shift_date = p_day and s.profile_id is not null
          and case p_shift when 'Day' then s.start_time >= '05:00' and s.start_time < '12:00'
                           when 'Evening' then s.start_time >= '12:00' and s.start_time < '20:00' and s.end_time > '20:00'
                           else s.start_time >= '20:00' or s.start_time < '05:00' end),
  u as (select (case p_shift when 'Day' then staff_day when 'Evening' then staff_evening else staff_night end)::int n from h)
  select greatest(r.n - a.n, 0), a.n, b.n,
         case when r.n = 0 then u.n when r.n - a.n <= 0 then 0 when a.n = 0 then u.n else least(u.n, greatest(r.n - a.n, 1)) end
  from r, a, b, u;
$$;
revoke execute on function away_shift_state(uuid, date, text) from public, anon, authenticated;

-- Add the youth-away section to one checklist.
create or replace function add_away_duties(p_checklist uuid) returns int
language plpgsql security definer set search_path = public as $$
declare c shift_checklists; n int := 0; cert record; jobs int;
begin
  select * into c from shift_checklists where id = p_checklist;
  if c.id is null then raise exception 'Checklist not found.'; end if;
  if auth.uid() is not null and c.profile_id <> auth.uid() then raise exception 'This is not your checklist.'; end if;
  if c.status = 'Signed' then raise exception 'This checklist is signed and locked.'; end if;
  if c.away_mode then return 0; end if;

  -- Training first.
  select cert_type, expires_on into cert from certifications
   where profile_id = c.profile_id and expires_on between current_date and current_date + 60 order by expires_on limit 1;
  insert into shift_checklist_ticks (checklist_id, code, section, area, sort, item, critical)
  values (p_checklist, 'AW-TRAIN', 'Away', 'Records', 900,
    case when cert.cert_type is not null
      then 'Training first: renew ' || cert.cert_type || ' (expires ' || to_char(cert.expires_on, 'Mon DD') || ') — book it or do the online part in Evergreen Academy'
      else 'Training: finish one Evergreen Academy course or quiz from your 90-day plan' end, false);
  n := 1;

  -- 2 or 3 jobs, the ones not done for the longest time at this house.
  jobs := case when c.shift = 'Night' then 2 else 3 end;
  insert into shift_checklist_ticks (checklist_id, code, section, area, sort, item, critical)
  select p_checklist, p.code, 'Away', p.area, 900 + p.sort, p.item, false
    from away_duty_pool p
    left join lateral (select max(t.at) last_done from shift_checklist_ticks t join shift_checklists x on x.id = t.checklist_id
                        where x.home_id = c.home_id and t.code = p.code and t.status = 'Done') d on true
   where not (c.shift = 'Night' and p.code in ('AW-OUT', 'AW-STOCK'))
   order by d.last_done nulls first, p.sort
   limit jobs;
  get diagnostics jobs = row_count;
  update shift_checklists set away_mode = true where id = p_checklist;
  return n + jobs;
end $$;
grant execute on function add_away_duties(uuid) to authenticated;

-- Opening a checklist: the usual items, then the youth-away section if this shift has no youth home or extra staff.
create or replace function open_shift_checklist(p_home uuid, p_at timestamptz default now(), p_profile uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare s record; h homes; cid uuid; who uuid := coalesce(p_profile, auth.uid()); dow int; st record;
begin
  if p_profile is not null and p_profile <> auth.uid() and auth.uid() is not null then
    raise exception 'You can only open your own checklist.';
  end if;
  select * into h from homes where id = p_home;
  if h.id is null then raise exception 'House not found.'; end if;
  perform seed_house_checklist(p_home);
  select * into s from house_shift_at(p_home, p_at);
  insert into shift_checklists (home_id, profile_id, shift_date, shift, starts_at, ends_at)
  values (p_home, who, s.shift_date, s.shift, s.starts_at, s.ends_at)
  on conflict (profile_id, home_id, shift_date, shift) do nothing
  returning id into cid;
  if cid is null then
    select id into cid from shift_checklists where profile_id = who and home_id = p_home and shift_date = s.shift_date and shift = s.shift;
    return cid;
  end if;
  dow := extract(dow from s.shift_date)::int;
  insert into shift_checklist_ticks (checklist_id, item_id, code, section, area, sort, item, critical)
  select cid, i.id, i.code, i.shift, i.area, i.sort, i.item, i.critical
  from house_checklist_items i
  where i.home_id = p_home and i.active and i.shift in ('Start', s.shift, 'End')
    and (i.weekday is null or i.weekday = dow)
    and (i.only_if is null or (i.only_if = 'med_count' and h.med_count_required))
  on conflict do nothing;
  begin
    select * into st from away_shift_state(p_home, s.shift_date, s.shift);
    if st.away > 0 and (st.home_now = 0 or st.booked > st.suggested) then
      perform add_away_duties(cid);
    end if;
  exception when others then null;  -- never block opening a checklist
  end;
  return cid;
end $$;
revoke execute on function open_shift_checklist(uuid, timestamptz, uuid) from public, anon;
grant execute on function open_shift_checklist(uuid, timestamptz, uuid) to authenticated;

-- What I did during youth-away time (staff write it on their own open checklist).
create or replace function save_away_note(p_checklist uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update shift_checklists set away_note = nullif(trim(left(coalesce(p_note, ''), 1000)), '')
   where id = p_checklist and profile_id = auth.uid() and status = 'Open';
  if not found then raise exception 'You can only write on your own open checklist.'; end if;
end $$;
grant execute on function save_away_note(uuid, text) to authenticated;

-- Signing: the youth-away note is required when the section is on the checklist.
create or replace function sign_shift_checklist(p_id uuid, p_initials text) returns void
language plpgsql security definer set search_path = public as $$
declare c shift_checklists; left_n int; sig text; ini text := upper(regexp_replace(coalesce(p_initials, ''), '[^A-Za-z]', '', 'g'));
begin
  select * into c from shift_checklists where id = p_id;
  if c.id is null or c.profile_id <> auth.uid() then raise exception 'This is not your checklist.'; end if;
  if c.status = 'Signed' then raise exception 'Already signed.'; end if;
  if length(ini) < 2 or length(ini) > 4 then raise exception 'Type your initials (2 to 4 letters) to sign.'; end if;
  select count(*) into left_n from shift_checklist_ticks where checklist_id = p_id and status is null;
  if left_n > 0 then raise exception '% item(s) still to tick before you can sign.', left_n; end if;
  if c.away_mode and length(trim(coalesce(c.away_note, ''))) < 15 then
    raise exception 'Write what you did during youth-away time (a sentence or two) before you sign.';
  end if;
  select signature_image into sig from onboardings where profile_id = auth.uid();
  perform set_config('evg.cl_sign', '1', true);
  update shift_checklists set status = 'Signed', initials = ini, signature_image = sig, signed_at = now() where id = p_id;
end $$;
grant execute on function sign_shift_checklist(uuid, text) to authenticated;

-- ---------- Relief release ----------
create table if not exists relief_releases (
  id          uuid primary key default gen_random_uuid(),
  shift_id    uuid,
  home_id     uuid references homes,
  profile_id  uuid references profiles,
  shift_date  date not null,
  start_time  time,
  end_time    time,
  hours_notice numeric,
  reason      text,
  released_by uuid references profiles default auth.uid(),
  released_at timestamptz not null default now()
);
alter table relief_releases enable row level security;
drop policy if exists relief_releases_read on relief_releases;
create policy relief_releases_read on relief_releases for select to authenticated
  using (profile_id = auth.uid() or app_role() = 'admin' or (coalesce(app_level(), 0) >= 2 and coalesce(app_group(), '') = '' and app_scope_home('ind', home_id)));

-- Relief shifts not needed while youth are away (start more than 24 hours from now).
create or replace function relief_release_candidates(p_home uuid)
returns table (shift_id uuid, shift_date date, start_time time, end_time time, label text, profile_id uuid, full_name text, hours_notice numeric, home_now int, booked int, suggested int)
language sql stable security definer set search_path = public as $$
  select s.id, s.shift_date, s.start_time, s.end_time, s.label, s.profile_id, p.full_name,
         round((extract(epoch from (shift_start_ts(s.shift_date, s.start_time) - now())) / 3600)::numeric, 1),
         st.home_now, st.booked, st.suggested
    from shifts s
    join profiles p on p.id = s.profile_id
    join staff_details d on d.profile_id = s.profile_id and d.employment_type = 'Casual'
    cross join lateral away_shift_state(s.home_id, s.shift_date,
      case when s.start_time >= '05:00' and s.start_time < '12:00' then 'Day'
           when s.start_time >= '12:00' and s.start_time < '20:00' then 'Evening' else 'Night' end) st
   where s.home_id = p_home and s.shift_date between current_date and current_date + 30
     and shift_start_ts(s.shift_date, s.start_time) > now() + interval '24 hours'
     and st.away > 0 and st.booked > st.suggested
     and (app_role() = 'admin' or (coalesce(app_level(), 0) >= 2 and coalesce(app_group(), '') = '' and app_scope_home('ind', p_home)))
   order by s.shift_date, s.start_time;
$$;
grant execute on function relief_release_candidates(uuid) to authenticated;

create or replace function release_relief_shift(p_shift uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s shifts; hrs numeric; st record; nm text; hname text; kind text;
begin
  if not (app_role() = 'admin' or (coalesce(app_level(), 0) >= 2 and coalesce(app_group(), '') = '')) then
    raise exception 'Only a Program Coordinator, Program Manager or above can release a shift.';
  end if;
  select * into s from shifts where id = p_shift for update;
  if s.id is null or s.profile_id is null then raise exception 'That shift is not booked.'; end if;
  if coalesce(app_role()::text, '') <> 'admin' and not app_scope_home('ind', s.home_id) then raise exception 'That shift is not at your house.'; end if;
  if not exists (select 1 from staff_details where profile_id = s.profile_id and employment_type = 'Casual') then
    raise exception 'Only relief (casual) shifts can be released. Full-time and part-time staff do youth-away duties instead.';
  end if;
  hrs := round((extract(epoch from (shift_start_ts(s.shift_date, s.start_time) - now())) / 3600)::numeric, 1);
  if hrs < 24 then raise exception 'Less than 24 hours before the shift: keep it and use youth-away duties.'; end if;
  kind := case when s.start_time >= '05:00' and s.start_time < '12:00' then 'Day' when s.start_time >= '12:00' and s.start_time < '20:00' then 'Evening' else 'Night' end;
  select * into st from away_shift_state(s.home_id, s.shift_date, kind);
  if not (st.away > 0 and st.booked > st.suggested) then raise exception 'This shift is still needed for the youth at home.'; end if;
  select full_name into nm from profiles where id = s.profile_id;
  select name into hname from homes where id = s.home_id;
  insert into relief_releases (shift_id, home_id, profile_id, shift_date, start_time, end_time, hours_notice, reason)
  values (s.id, s.home_id, s.profile_id, s.shift_date, s.start_time, s.end_time, hrs, 'Youth away: staff not needed');
  perform notify_now(s.profile_id, 'Shift cancelled: ' || to_char(s.shift_date, 'Dy Mon DD') || ' ' || to_char(s.start_time, 'HH24:MI') || '–' || to_char(s.end_time, 'HH24:MI'),
    'Your relief shift at ' || coalesce(hname, 'the house') || ' is not needed because the youth are away. You are told ' || round(hrs) || ' hours ahead. Thank you — watch Open shifts for other work.',
    '/schedule?tab=open', 'relrel:' || s.id);
  delete from shifts where id = s.id;
end $$;
grant execute on function release_relief_shift(uuid) to authenticated;

-- When an away is logged, tell the leaders if relief shifts can be released.
create or replace function resident_away_relief_hint() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; pid uuid;
begin
  select count(*) into n from shifts s join staff_details d on d.profile_id = s.profile_id and d.employment_type = 'Casual'
   where s.home_id = new.home_id and s.shift_date >= new.away_from and s.shift_date < new.back_on
     and shift_start_ts(s.shift_date, s.start_time) > now() + interval '24 hours';
  if n > 0 then
    for pid in select x from house_leaders(new.home_id) x loop
      perform notify(pid, '🏖 Relief shifts may not be needed (' || n || ')',
        'Youth are away ' || to_char(new.away_from, 'Mon DD') || '–' || to_char(new.back_on, 'Mon DD') || '. Check Youth away: release any relief shift that isn''t needed, with one tap.',
        '/away?home=' || new.home_id, 'awayrel:' || new.id || ':' || pid);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists resident_away_relief_hint on resident_away;
create trigger resident_away_relief_hint after insert on resident_away for each row execute function resident_away_relief_hint();

select 'youth-away duties ready' as result;
