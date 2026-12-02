-- Work permits (Dec 2, 2026): applicants give their status in Canada; anyone on a permit uploads proof and the
-- expiry date. Staff permits are tracked like certificates (certifications, cert_type 'Work permit'):
--   · reminders at 90, 60, 30 and 7 days and on expiry, to the staff member, their house leaders
--     (PC / PM / on-call), HR and the Administrator (renewals take months, so warnings start early);
--   · an expired permit takes a house staff member off the schedule until a valid permit, or proof of
--     maintained status (applied to renew before it expired), is on file.
-- Safe to run again.
alter table public.job_applications add column if not exists permit_path text, add column if not exists permit_name text;

create or replace function public.cert_kind(t text) returns text language sql immutable set search_path = public, extensions, pg_temp as $$
  select case
    when t ilike '%criminal%' then 'crc'
    when t ilike '%first aid%' then 'first_aid'
    when t ilike '%nvci%' or t ilike '%crisis intervention%' then 'nvci'
    when t ilike '%driver%' or t ilike '%abstract%' then 'driver'
    when t ilike '%medication%' then 'meds'
    when t ilike '%work permit%' or t ilike '%study permit%' or t ilike '%maintained status%' then 'work_permit'
    else 'other' end;
$$;

create or replace function public.cert_label(k text) returns text language sql immutable set search_path = public, extensions, pg_temp as $$
  select case k when 'crc' then 'criminal record check' when 'first_aid' then 'First Aid & CPR'
    when 'nvci' then 'NVCI' when 'driver' then 'driver’s licence / abstract' when 'meds' then 'Medication Administration'
    when 'work_permit' then 'work permit'
    else 'certificate' end;
$$;

create or replace function public.cleared_on(p_profile uuid, p_day date default current_date) returns text
language plpgsql stable security definer set search_path = public as $$
declare p profiles; hired date; u date;
begin
  select * into p from profiles where id = p_profile;
  if p.id is null or p.staff_group is not null or coalesce(p.level, 1) > 3 or p.role = 'admin' then return null; end if;
  select hire_date into hired from staff_details where profile_id = p_profile;
  u := cert_until(p_profile, 'work_permit');
  if u is not null and u < p_day then return 'Work permit expired on ' || to_char(u, 'Mon DD, YYYY') || '. No shifts until a valid permit, or proof of maintained status, is on file.'; end if;
  u := cert_until(p_profile, 'crc');
  if u is null then return 'No criminal record check on file. No contact with youth or adults until it is cleared.'; end if;
  if u < p_day then return 'Criminal record check expired on ' || to_char(u, 'Mon DD, YYYY') || '.'; end if;
  u := cert_until(p_profile, 'first_aid');
  if u is null and hired is not null and p_day > hired + 7 then return 'No First Aid & CPR certificate on file (needed before solo shifts).'; end if;
  if u is not null and u < p_day then return 'First Aid & CPR expired on ' || to_char(u, 'Mon DD, YYYY') || '.'; end if;
  u := cert_until(p_profile, 'nvci');
  if u is null and hired is not null and p_day > hired + 90 then return 'No NVCI certificate on file (needed by day 90).'; end if;
  if u is not null and u < p_day then return 'NVCI expired on ' || to_char(u, 'Mon DD, YYYY') || '.'; end if;
  return null;
end $$;

create or replace function public.cert_daily() returns int language plpgsql security definer set search_path = public as $$
declare r record; pid uuid; n int := 0; bucket text; days int; why text; opened int;
begin
  -- 1. Reminders (each kind, once per bucket). Work permits: 90 / 60 / 30 / 7 days and expired, also to HR and the Administrator.
  for r in
    select p.id, p.full_name, p.home_id, k.kind, cert_until(p.id, k.kind) as until
      from profiles p cross join (values ('crc'), ('first_aid'), ('nvci'), ('driver'), ('meds'), ('work_permit')) k(kind)
     where p.active and p.role <> 'family' and p.staff_group is distinct from 'board'
       and (p.staff_group is null or k.kind = 'work_permit')
  loop
    continue when r.until is null or r.until = 'infinity'::date;
    days := r.until - current_date;
    bucket := case when days < 0 then 'exp' when days <= 7 then '7' when days <= 30 then '30'
                   when r.kind = 'work_permit' and days <= 60 then '60' when r.kind = 'work_permit' and days <= 90 then '90' else null end;
    continue when bucket is null;
    for pid in
      select r.id
      union select x from house_leaders(r.home_id) x where r.home_id is not null
      union select h.id from profiles h where r.kind = 'work_permit' and h.active and (h.role = 'admin' or h.staff_group = 'hr')
    loop
      perform notify(pid,
        case when bucket = 'exp' then '⛔ Expired: ' else '⏰ Renew soon: ' end || cert_label(r.kind) ||
          case when pid = r.id then '' else ' — ' || r.full_name end,
        case when bucket = 'exp'
             then 'Expired on ' || to_char(r.until, 'Mon DD, YYYY') || '. ' ||
                  case when r.kind in ('crc', 'first_aid', 'nvci', 'work_permit') then 'Off the schedule until renewed. ' else '' end ||
                  case when r.kind = 'work_permit' then 'Upload the new permit, or the IRCC letter showing the renewal was applied for before it expired (maintained status), in HR.'
                       else 'Upload the new certificate in HR.' end
             else 'Expires on ' || to_char(r.until, 'Mon DD, YYYY') || ' (' || days || ' days). ' ||
                  case when r.kind = 'work_permit' then 'Apply to IRCC to extend it before it expires, then upload the new permit or the IRCC acknowledgement in HR.'
                       else 'Book the renewal now and upload the new certificate in HR.' end end,
        '/hr/' || r.id, 'cert' || bucket || ':' || r.id || ':' || r.kind || ':' || r.until || ':' || pid);
      n := n + 1;
    end loop;
  end loop;

  -- 2. Shifts in the next 7 days for anyone not cleared become open shifts.
  for r in
    select s.profile_id, p.full_name, p.home_id, min(s.shift_date) as first_day, array_agg(s.id) as ids
      from shifts s join profiles p on p.id = s.profile_id
     where s.shift_date between current_date and current_date + 7 and cleared_on(s.profile_id, s.shift_date) is not null
     group by s.profile_id, p.full_name, p.home_id
  loop
    why := cleared_on(r.profile_id, r.first_day);
    update shifts set profile_id = null, open_reason = why, source = 'changed' where id = any (r.ids);
    get diagnostics opened = row_count;
    for pid in select r.profile_id union select x from house_leaders(r.home_id) x where r.home_id is not null loop
      perform notify(pid, '⛔ Off the schedule: ' || r.full_name,
        opened || ' shift(s) in the next 7 days are now open shifts. ' || why || ' Upload the renewed certificate in HR, then the shifts can be given back.',
        '/schedule?tab=open', 'certoff:' || r.profile_id || ':' || current_date || ':' || pid);
    end loop;
    n := n + opened;
  end loop;
  return n;
end $$;
revoke execute on function public.cert_daily() from public, anon, authenticated;
