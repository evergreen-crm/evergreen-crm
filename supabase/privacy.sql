-- Privacy requests, breaches and record keeping (CRM Gap Review A2, Dec 10 2026).
--   privacy_requests  – a person asks to see or correct their information (B.C. PIPA: answer within 30 days,
--                       not counting Saturdays and holidays; records held for MCFD/CLBC may need to go to the funder).
--   privacy_breaches  – any staff member reports a suspected breach; the privacy officers contain, assess and notify.
--   retention_rules   – how long each kind of record is kept (defaults to be confirmed by the lawyer).
--   retention_reviews – the decision taken when a file reaches its review date (kept, archived, returned, destroyed).
-- Privacy officers: the administrator and directors (level 4+, not HR/Payroll groups).
-- Safe to run more than once.

create or replace function can_privacy() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role() = 'admin' or (coalesce(app_level(), 0) >= 4 and app_group() is null), false);
$$;
grant execute on function can_privacy() to authenticated;

create or replace function privacy_officers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from profiles where active and (role = 'admin' or (coalesce(level, 0) >= 4 and staff_group is null));
$$;
revoke execute on function privacy_officers() from public, anon, authenticated;

create table if not exists privacy_requests (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('See my information', 'Correct my information', 'Withdraw consent', 'Privacy complaint')),
  requester_name  text not null check (length(requester_name) <= 120),
  requester_type  text not null check (requester_type in ('Youth or adult in care', 'Parent or guardian', 'Staff or former staff', 'Applicant', 'Other')),
  resident_id     uuid references residents on delete set null,
  profile_id      uuid references profiles on delete set null,
  received_on     date not null,
  due_on          date not null,
  details         text check (length(details) <= 2000),
  status          text not null default 'Received' check (status in ('Received', 'In progress', 'Extended', 'Referred to funder', 'Completed', 'Refused in part', 'Withdrawn')),
  extended_to     date,
  responded_on    date,
  outcome         text check (length(outcome) <= 2000),
  handled_by      uuid references profiles,
  created_by      uuid references profiles default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table privacy_requests enable row level security;
drop policy if exists "privacy requests officers" on privacy_requests;
create policy "privacy requests officers" on privacy_requests for all using (can_privacy()) with check (can_privacy());
drop trigger if exists audit_privacy_requests on privacy_requests;
create trigger audit_privacy_requests after insert or update or delete on privacy_requests for each row execute function write_audit();

create table if not exists privacy_breaches (
  id              uuid primary key default gen_random_uuid(),
  found_on        date not null,
  happened_on     date,
  what_happened   text not null check (length(what_happened) <= 3000),
  info_types      text[] not null default '{}',
  people_count    int check (people_count is null or people_count >= 0),
  home_id         uuid references homes on delete set null,
  contained       boolean not null default false,
  contained_how   text check (length(contained_how) <= 2000),
  risk            text check (risk is null or risk in ('Low', 'Medium', 'High')),
  risk_reasons    text check (length(risk_reasons) <= 2000),
  people_told_on  date,
  oipc_told_on    date,
  funder_told_on  date,
  prevention      text check (length(prevention) <= 2000),
  status          text not null default 'Reported' check (status in ('Reported', 'Contained', 'Assessed', 'Closed')),
  reported_by     uuid references profiles default auth.uid(),
  owner           uuid references profiles,
  created_at      timestamptz not null default now(),
  closed_at       timestamptz
);
alter table privacy_breaches enable row level security;
drop policy if exists "breach report" on privacy_breaches;
drop policy if exists "breach see" on privacy_breaches;
drop policy if exists "breach manage" on privacy_breaches;
create policy "breach report" on privacy_breaches for insert to authenticated with check (reported_by = auth.uid() and status = 'Reported');
create policy "breach see" on privacy_breaches for select using (can_privacy() or reported_by = auth.uid());
create policy "breach manage" on privacy_breaches for update using (can_privacy()) with check (can_privacy());
drop trigger if exists audit_privacy_breaches on privacy_breaches;
create trigger audit_privacy_breaches after insert or update or delete on privacy_breaches for each row execute function write_audit();

-- A new breach report alerts the privacy officers straight away.
create or replace function privacy_breach_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid; who text;
begin
  select full_name into who from profiles where id = new.reported_by;
  for o in select privacy_officers() loop
    if o is distinct from new.reported_by then
      perform notify_now(o, '🔐 Privacy breach reported', coalesce(who, 'Staff') || ': ' || left(new.what_happened, 160)
        || ' — contain it now, then assess the risk.', '/privacy#breaches', 'pbr:' || new.id || ':' || o);
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists privacy_breach_alert on privacy_breaches;
create trigger privacy_breach_alert after insert on privacy_breaches for each row execute function privacy_breach_alert();

create table if not exists retention_rules (
  key      text primary key,
  label    text not null,
  years    int not null check (years between 0 and 100),
  starts   text not null,
  action   text not null,
  sort     int not null default 0,
  confirmed boolean not null default false,
  updated_by uuid references profiles,
  updated_at timestamptz not null default now()
);
alter table retention_rules enable row level security;
drop policy if exists "retention rules see" on retention_rules;
drop policy if exists "retention rules edit" on retention_rules;
create policy "retention rules see" on retention_rules for select to authenticated using (true);
create policy "retention rules edit" on retention_rules for update using (can_privacy()) with check (can_privacy());
insert into retention_rules (key, label, years, starts, action, sort) values
  ('resident', 'Youth / adult care file', 7, 'after discharge', 'Return or transfer to the funder if the contract says so; otherwise archive, then destroy securely.', 1),
  ('staff', 'Staff file (HR, training, letters)', 7, 'after the last day of work', 'Archive, then destroy securely.', 2),
  ('payroll', 'Time and payroll records', 7, 'after the end of the year', 'Keep for CRA and Employment Standards, then destroy securely.', 3),
  ('applicant', 'Job applicants not hired', 1, 'after the hiring decision', 'Destroy securely (at least one year, so the person can ask to see it).', 4),
  ('incident', 'Incident and complaint records', 7, 'after the file is closed', 'Keep with the care file; follow the funder contract.', 5)
on conflict (key) do nothing;

create table if not exists retention_reviews (
  id           uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('resident', 'staff', 'applicant')),
  subject_id   uuid not null,
  subject_name text,
  decision     text not null check (decision in ('Keep longer', 'Archived', 'Returned to funder', 'Destroyed securely')),
  note         text check (length(note) <= 1000),
  decided_by   uuid references profiles default auth.uid(),
  decided_at   timestamptz not null default now()
);
alter table retention_reviews enable row level security;
drop policy if exists "retention reviews" on retention_reviews;
create policy "retention reviews" on retention_reviews for all using (can_privacy()) with check (can_privacy());
drop trigger if exists audit_retention_reviews on retention_reviews;
create trigger audit_retention_reviews after insert or update or delete on retention_reviews for each row execute function write_audit();

-- Every morning: requests due in 5 days or overdue, and breaches still open.
create or replace function privacy_daily() returns void
language plpgsql security definer set search_path = public as $$
declare r record; o uuid; today date := (now() at time zone evg_tz())::date;
begin
  for r in select * from privacy_requests where status in ('Received', 'In progress', 'Extended')
             and coalesce(extended_to, due_on) <= today + 5 loop
    for o in select privacy_officers() loop
      perform notify(o, case when coalesce(r.extended_to, r.due_on) < today then '🔐 Privacy request OVERDUE' else '🔐 Privacy request due soon' end,
        r.kind || ' from ' || r.requester_name || ' — answer by ' || to_char(coalesce(r.extended_to, r.due_on), 'Mon DD') || '.',
        '/privacy#requests', 'preq:' || r.id || ':' || today || ':' || o);
    end loop;
  end loop;
  for r in select * from privacy_breaches where status <> 'Closed' and created_at < now() - interval '2 days' loop
    for o in select privacy_officers() loop
      perform notify(o, '🔐 Privacy breach still open', left(r.what_happened, 140) || ' — status: ' || r.status || '.',
        '/privacy#breaches', 'pbo:' || r.id || ':' || today || ':' || o);
    end loop;
  end loop;
end $$;
revoke execute on function privacy_daily() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'evergreen-privacy-daily';
    perform cron.schedule('evergreen-privacy-daily', '10 15 * * *', 'select public.privacy_daily()');   -- 7:10 am Vancouver (PST)
  end if;
end $$;

select 'privacy ready' as result;
