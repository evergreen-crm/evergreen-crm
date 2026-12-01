-- 🎒 School tracker (Dec 1, 2026): each youth's school details, daily attendance, report cards / IEPs,
-- and alerts (3 unexcused absences in 10 school days, or any suspension). Same access as the rest of the
-- resident's file: staff of the house read and record; the PC and above edit school details. Safe to run again.

create table if not exists public.resident_school (
  resident_id uuid primary key references public.residents(id) on delete cascade,
  home_id uuid references public.homes(id),
  school_type text not null default 'School' check (school_type in ('School', 'Alternate program', 'Online / distributed learning', 'Day program (adult)', 'Not enrolled', 'Graduated', 'Working')),
  school_name text,
  grade text,
  enrolled_on date,
  school_days text not null default 'Mon,Tue,Wed,Thu,Fri',
  start_time time,
  end_time time,
  transport text,
  iep boolean not null default false,
  iep_review_on date,
  contact_name text,
  contact_role text,
  contact_phone text,
  contact_email text,
  notes text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.resident_school enable row level security;

create table if not exists public.school_days (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete cascade,
  home_id uuid references public.homes(id),
  day date not null,
  status text not null check (status in ('Attended', 'Late', 'Left early', 'Absent – sick', 'Absent – excused', 'Absent – unexcused', 'Suspended', 'No school')),
  note text,
  recorded_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resident_id, day)
);
create index if not exists school_days_home_day on public.school_days (home_id, day);
alter table public.school_days enable row level security;

-- Report cards, IEPs and school letters are kept in the resident's Documents (category "School / day program").

-- Keep home_id in step with the resident (the house decides who can see it).
create or replace function public.school_set_home() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.home_id := (select home_id from residents where id = new.resident_id);
  return new;
end $$;
revoke all on function public.school_set_home() from public, anon, authenticated;
drop trigger if exists school_set_home on public.resident_school;
create trigger school_set_home before insert or update on public.resident_school for each row execute function public.school_set_home();
drop trigger if exists school_set_home on public.school_days;
create trigger school_set_home before insert or update on public.school_days for each row execute function public.school_set_home();

-- Access: read = anyone who can see the resident's file; record attendance / upload = staff who write in it;
-- school details = the PC and above (who manage the file).
drop policy if exists resident_school_read on public.resident_school;
create policy resident_school_read on public.resident_school for select to authenticated using (app_scope_home('ind', home_id));
drop policy if exists resident_school_write on public.resident_school;
-- The house's PC (level 2, not HR/Payroll) and managers edit school details; frontline staff record days only.
create policy resident_school_write on public.resident_school for all to authenticated
  using (ind_manage(home_id) or app_role() = 'admin' or (ind_write(home_id) and coalesce(app_level(), 0) >= 2 and app_group() is null))
  with check (ind_manage(resident_home(resident_id)) or app_role() = 'admin' or (ind_write(resident_home(resident_id)) and coalesce(app_level(), 0) >= 2 and app_group() is null));

drop policy if exists school_days_read on public.school_days;
create policy school_days_read on public.school_days for select to authenticated using (app_scope_home('ind', home_id));
drop policy if exists school_days_add on public.school_days;
create policy school_days_add on public.school_days for insert to authenticated with check (ind_write(resident_home(resident_id)));
drop policy if exists school_days_edit on public.school_days;
create policy school_days_edit on public.school_days for update to authenticated
  using (ind_write(home_id)) with check (ind_write(resident_home(resident_id)));


revoke all on public.resident_school, public.school_days from anon;
grant select, insert, update on public.resident_school, public.school_days to authenticated;

-- Alerts: a suspension, or a 3rd unexcused absence in the last 10 school days → the PC (or PM), with a reminder
-- to let the social worker know.
create or replace function public.school_day_alert() returns trigger language plpgsql security definer set search_path = public as $$
declare v uuid; n int; who text;
begin
  select coalesce(preferred_name, first_name) || ' ' || left(last_name, 1) || '.' into who from residents where id = new.resident_id;
  if new.status = 'Suspended' and (tg_op = 'INSERT' or old.status is distinct from 'Suspended') then
    for v in select * from house_alert_people(new.home_id, 'pc') loop
      perform notify(v, '🎒 ' || who || ' was suspended from school',
        'Record what happened, upload the school’s letter, and let the social worker know today.',
        '/residents/' || new.resident_id || '?tab=school', 'school-susp:' || new.resident_id || ':' || new.day || ':' || v);
    end loop;
  end if;
  if new.status = 'Absent – unexcused' then
    select count(*) into n from (
      select status from school_days where resident_id = new.resident_id and status <> 'No school' and day <= new.day
      order by day desc limit 10) x where status = 'Absent – unexcused';
    if n >= 3 then
      for v in select * from house_alert_people(new.home_id, 'pc') loop
        perform notify(v, '🎒 ' || who || ': ' || n || ' unexcused absences in the last 10 school days',
          'Talk with the youth and the school, and let the social worker know.',
          '/residents/' || new.resident_id || '?tab=school', 'school-abs:' || new.resident_id || ':' || to_char(new.day, 'IYYY-IW') || ':' || v);
      end loop;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.school_day_alert() from public, anon, authenticated;
drop trigger if exists school_day_alert on public.school_days;
create trigger school_day_alert after insert or update on public.school_days for each row execute function public.school_day_alert();

