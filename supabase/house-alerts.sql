-- House alerts every 30 minutes (Roles plan D3, Nov 29 2026). Runs in the database (pg_cron), so it works on the
-- free hosting plan. Sends a 🔔 notification to the house's Program Coordinator, then – if the problem is still
-- there – to the Program Manager. Each alert is sent once (dedupe key). Times are Vancouver time.
--   💊 a medication dose not signed: PC after 1 hour, PM after 3 hours
--   🚨 a critical incident not phoned in to the funder: PC after 1 hour, PM after 4 hours
--   👥 a shift on now with nobody assigned: PC after 30 minutes, PM after 2 hours
create extension if not exists pg_cron;

-- The people to tell for a house: 'pc' = Program Coordinators of the house (or the PMs if there is none);
-- 'pm' = Program Managers who cover the house (or Directors of Operations and up if there is none).
create or replace function house_alert_people(h uuid, who text) returns setof uuid
language sql stable security definer set search_path = public as $$
  with pc as (
    select p.id from profiles p where p.active and coalesce(p.level, 1) = 2 and p.staff_group is null
      and (p.home_id = h or exists (select 1 from manager_homes m where m.profile_id = p.id and m.home_id = h))),
  pm as (
    select p.id from profiles p where p.active and coalesce(p.level, 1) = 3
      and (p.home_id = h or exists (select 1 from manager_homes m where m.profile_id = p.id and m.home_id = h))),
  -- Fallback when a house has no Program Manager: the Director of Operations (or the next level up if there is none).
  dir as (select p.id from profiles p where p.active and p.staff_group is null and coalesce(p.level, 1) = (
            select min(coalesce(q.level, 1)) from profiles q where q.active and q.staff_group is null and coalesce(q.level, 1) between 4 and 7))
  select id from pc where who = 'pc'
  union all select id from pm where who = 'pc' and not exists (select 1 from pc)
  union all select id from pm where who = 'pm'
  union all select id from dir where who = 'pm' and not exists (select 1 from pm);
$$;

create or replace function house_alert_scan() returns int
language plpgsql security definer set search_path = public as $$
declare
  local_now timestamp := now() at time zone 'America/Vancouver';
  today date := local_now::date;
  n int := 0; r record; who text; pid uuid; late_min int;
begin
  -- 💊 medication doses not signed today
  for r in
    select m.id mid, m.name med, t::time at_time, res.id rid, res.home_id hid, h.name house,
           trim(coalesce(res.first_name, '') || ' ' || left(coalesce(res.last_name, ''), 1)) || '.' person
    from medications m
    join residents res on res.id = m.resident_id and res.discharge_date is null
    join homes h on h.id = res.home_id
    cross join lateral unnest(m.times) t
    where m.active and (m.start_date is null or m.start_date <= today) and (m.end_date is null or m.end_date >= today)
      and t ~ '^\d{1,2}:\d{2}'
      and not exists (select 1 from med_administrations a where a.medication_id = m.id and a.admin_date = today and left(a.scheduled_time, 5) = to_char(t::time, 'HH24:MI'))
  loop
    late_min := extract(epoch from (local_now - (today + r.at_time))) / 60;
    foreach who in array array['pc', 'pm'] loop
      if (who = 'pc' and late_min >= 60) or (who = 'pm' and late_min >= 180) then
        for pid in select house_alert_people(r.hid, who) loop
          perform notify(pid, '💊 Medication not signed – ' || r.house,
            r.person || ': ' || r.med || ' due at ' || to_char(r.at_time, 'HH24:MI') || ' is not signed (' || (late_min / 60) || ' h late).',
            '/residents/' || r.rid || '?tab=mar', 'alert:med:' || r.mid || ':' || today || ':' || r.at_time || ':' || who || ':' || pid);
          n := n + 1;
        end loop;
      end if;
    end loop;
  end loop;

  -- 🚨 critical incidents not yet phoned in to the funder
  for r in
    select i.id iid, i.home_id hid, h.name house, i.incident_type, i.resident_id rid, i.created_at
    from incidents i join homes h on h.id = i.home_id
    where i.status = 'Open' and i.is_critical and i.verbal_report_at is null and i.created_at > now() - interval '14 days'
  loop
    late_min := extract(epoch from (now() - r.created_at)) / 60;
    foreach who in array array['pc', 'pm'] loop
      if (who = 'pc' and late_min >= 60) or (who = 'pm' and late_min >= 240) then
        for pid in select house_alert_people(r.hid, who) loop
          perform notify(pid, '🚨 Critical incident not reported – ' || r.house,
            r.incident_type || ': the funder has not been told by phone yet. Record the verbal report when it is done.',
            '/residents/' || r.rid || '?tab=incidents', 'alert:inc:' || r.iid || ':' || who || ':' || pid);
          n := n + 1;
        end loop;
      end if;
    end loop;
  end loop;

  -- 👥 shifts on now with nobody assigned
  for r in
    select s.id sid, s.home_id hid, h.name house, s.start_time, s.end_time
    from shifts s join homes h on h.id = s.home_id
    where s.shift_date = today and s.profile_id is null and s.start_time <= local_now::time
      and (s.end_time > local_now::time or s.end_time <= s.start_time)
  loop
    late_min := extract(epoch from (local_now - (today + r.start_time))) / 60;
    foreach who in array array['pc', 'pm'] loop
      if (who = 'pc' and late_min >= 30) or (who = 'pm' and late_min >= 120) then
        for pid in select house_alert_people(r.hid, who) loop
          perform notify(pid, '👥 Shift with nobody on it – ' || r.house,
            'The ' || to_char(r.start_time, 'HH24:MI') || '–' || to_char(r.end_time, 'HH24:MI') || ' shift started with nobody assigned. Find cover now.',
            '/board/' || r.hid, 'alert:shift:' || r.sid || ':' || who || ':' || pid);
          n := n + 1;
        end loop;
      end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function house_alert_scan() from public, anon, authenticated;
revoke execute on function house_alert_people(uuid, text) from public, anon, authenticated;

select cron.unschedule('house-alerts') where exists (select 1 from cron.job where jobname = 'house-alerts');
select cron.schedule('house-alerts', '*/30 * * * *', $$select public.house_alert_scan()$$);
select 'house alerts scheduled every 30 minutes' as result;
