-- Monthly progress report per youth / adult for the funder (MCFD / CLBC) — CRM Gap Review D11, Dec 12 2026.
-- The numbers (days in care, goals, health, school, safety, mood) are worked out on the page from the month's records.
-- This table keeps only what the coordinator writes, and who signed and sent it.
--  · Write: the house Program Coordinator (level 2 at that house), Program Managers, directors, admin.
--  · Sign: same people. Once signed, the words are locked; a PM or director can reopen it (back to Draft).
--  · Sent: who it went to and when (e.g. the social worker / CLBC facilitator).
--  · Reminders: on the 1st the house coordinator(s) are told the reports for last month are due by the 10th;
--    on the 8th anything not signed is flagged to the coordinator and the PM.

create table if not exists monthly_reports (
  id          uuid primary key default gen_random_uuid(),
  resident_id uuid not null references residents on delete cascade,
  month       date not null check (extract(day from month) = 1),
  summary     text check (length(summary) <= 4000),
  highlights  text check (length(highlights) <= 2000),
  concerns    text check (length(concerns) <= 2000),
  next_steps  text check (length(next_steps) <= 2000),
  person_view text check (length(person_view) <= 2000),
  status      text not null default 'Draft' check (status in ('Draft', 'Signed', 'Sent')),
  signed_by   uuid references profiles,
  signed_at   timestamptz,
  sent_on     date,
  sent_to     text check (length(sent_to) <= 200),
  sent_by     uuid references profiles,
  updated_by  uuid references profiles default auth.uid(),
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  unique (resident_id, month)
);
alter table monthly_reports enable row level security;

create or replace function monthly_report_can_write(p_resident uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(ind_manage(resident_home(p_resident)) or (coalesce(app_level(), 0) >= 2 and app_group() is null and ind_write(resident_home(p_resident))), false);
$$;
grant execute on function monthly_report_can_write(uuid) to authenticated;
revoke execute on function monthly_report_can_write(uuid) from public, anon;

create or replace function monthly_report_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss boolean := coalesce(app_role()::text = 'admin' or (coalesce(app_level(), 0) >= 3 and app_group() is null), false);
begin
  new.updated_by := auth.uid(); new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.status <> 'Draft' then raise exception 'Save the report as a draft first, then sign it.'; end if;
    return new;
  end if;
  if new.resident_id <> old.resident_id or new.month <> old.month then raise exception 'You can’t move a report to another person or month.'; end if;
  if old.status in ('Signed', 'Sent') then
    if new.status = 'Draft' then
      if not boss then raise exception 'Only a Program Manager or director can reopen a signed report.'; end if;
      new.signed_by := null; new.signed_at := null; new.sent_on := null; new.sent_to := null; new.sent_by := null;
      return new;
    end if;
    if (new.summary, new.highlights, new.concerns, new.next_steps, new.person_view) is distinct from (old.summary, old.highlights, old.concerns, old.next_steps, old.person_view) then
      raise exception 'This report is signed. Ask a Program Manager to reopen it to change the words.';
    end if;
  end if;
  if new.status = 'Signed' and old.status = 'Draft' then
    if coalesce(trim(new.summary), '') = '' then raise exception 'Write the summary before signing.'; end if;
    new.signed_by := auth.uid(); new.signed_at := now();
  end if;
  if new.status = 'Sent' then
    if old.status = 'Draft' then raise exception 'Sign the report before sending it.'; end if;
    if coalesce(trim(new.sent_to), '') = '' or new.sent_on is null then raise exception 'Say who it was sent to and when.'; end if;
    if old.status = 'Signed' then new.sent_by := auth.uid(); end if;
  end if;
  return new;
end $$;
create trigger monthly_report_guard before insert or update on monthly_reports for each row execute function monthly_report_guard();
create trigger audit_monthly_reports after insert or update or delete on monthly_reports for each row execute function write_audit();

-- Daily at 16:05 UTC (8:05 am in winter, 9:05 am in summer, Pacific): on the 1st, due reminder; on the 8th, not-signed reminder.
create or replace function monthly_report_tick() returns int
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone evg_tz())::date; m date := (date_trunc('month', (now() at time zone evg_tz())::date) - interval '1 month')::date;
        h record; who uuid; n int := 0; missing int;
begin
  if extract(day from today) not in (1, 8) then return 0; end if;
  for h in select r.home_id, count(*) as people,
                  count(*) filter (where not exists (select 1 from monthly_reports x where x.resident_id = r.id and x.month = m and x.status in ('Signed', 'Sent'))) as not_signed
             from residents r join homes ho on ho.id = r.home_id
            where r.first_name !~* '^(test|sample|practice)' and ho.name !~* '^(test|sample|practice)'
              and coalesce(r.admission_date, '1900-01-01') <= (m + interval '1 month - 1 day')::date
              and (r.discharge_date is null or r.discharge_date >= m)
            group by r.home_id loop
    missing := h.not_signed;
    if missing = 0 then continue; end if;
    for who in select p.id from profiles p where p.active and p.home_id = h.home_id and p.level = 2 and p.staff_group is null
               union select mh.profile_id from manager_homes mh join profiles p on p.id = mh.profile_id and p.active
                      where mh.home_id = h.home_id and extract(day from today) = 8 loop
      perform notify(who,
        case when extract(day from today) = 1 then '📄 Monthly reports due by the 10th' else '⏰ Monthly reports not signed yet' end,
        missing || ' of ' || h.people || ' report(s) for ' || to_char(m, 'FMMonth YYYY') || ' at ' || (select name from homes where id = h.home_id) || ' still to write and sign.',
        '/reports/monthly?m=' || to_char(m, 'YYYY-MM'), 'mrep:' || h.home_id || ':' || m || ':' || extract(day from today) || ':' || who);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function monthly_report_tick() from public, anon, authenticated;
select cron.schedule('evergreen-monthly-reports', '5 16 * * *', 'select monthly_report_tick()');

create policy "monthly reports see" on monthly_reports for select to authenticated using (app_scope_home('ind', resident_home(resident_id)));
create policy "monthly reports add" on monthly_reports for insert to authenticated with check (monthly_report_can_write(resident_id));
create policy "monthly reports edit" on monthly_reports for update to authenticated using (monthly_report_can_write(resident_id)) with check (monthly_report_can_write(resident_id));
