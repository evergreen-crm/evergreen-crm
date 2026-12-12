-- Medication safety (CRM Gap Review A1, Dec 10 2026).
--   1. Controlled medications: count at shift change with a witness; a wrong count starts an incident.
--   2. Supply: doses on hand go down when a dose is Given; refills add to it; a low supply alerts the house leaders.
--   3. Overdue doses: a scheduled dose not signed 60 minutes after its time alerts the staff on shift and the leaders.
--   4. PRN follow-up: 45 minutes after a PRN is given, the staff member is asked "did it work?".
--   5. A dose signed as "Error" starts a Medication error incident automatically and alerts the leaders.
-- Safe to run more than once.

alter table medications add column if not exists controlled boolean not null default false;
alter table medications add column if not exists supply_count numeric(8,2);
alter table medications add column if not exists refill_at numeric(8,2);
alter table medications add column if not exists pharmacy text;

alter table med_administrations add column if not exists prn_effect text check (prn_effect is null or length(prn_effect) <= 300);
alter table med_administrations add column if not exists prn_effect_at timestamptz;
alter table med_administrations add column if not exists prn_effect_by uuid references profiles;
alter table med_administrations add column if not exists incident_id uuid references incidents on delete set null;

-- Counts of controlled medications and refills.
create table if not exists med_counts (
  id            uuid primary key default gen_random_uuid(),
  medication_id uuid not null references medications on delete cascade,
  resident_id   uuid not null references residents on delete cascade,
  home_id       uuid references homes,
  kind          text not null default 'Count' check (kind in ('Count', 'Refill')),
  expected      numeric(8,2),
  counted       numeric(8,2) not null,
  counted_by    uuid not null references profiles default auth.uid(),
  witness_by    uuid references profiles,
  note          text check (note is null or length(note) <= 300),
  incident_id   uuid references incidents on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists med_counts_med on med_counts (medication_id, created_at desc);
alter table med_counts enable row level security;
drop policy if exists "med counts see" on med_counts;
create policy "med counts see" on med_counts for select using (
  app_role() in ('admin', 'manager') or (app_role() = 'staff' and resident_home(resident_id) = app_home()));
drop trigger if exists audit_med_counts on med_counts;
create trigger audit_med_counts after insert or update or delete on med_counts for each row execute function write_audit();

-- Can the signed-in person work with this resident's medications?
create or replace function med_can_touch(p_resident uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role() in ('admin', 'manager') or (app_role() = 'staff' and resident_home(p_resident) = app_home()), false);
$$;

-- Start a Medication error incident (used by the dose trigger and by a wrong count).
create or replace function med_incident(p_resident uuid, p_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r residents; iid uuid; ldr uuid; nm text;
begin
  select * into r from residents where id = p_resident;
  insert into incidents (resident_id, home_id, occurred_on, occurred_time, incident_type, description, status, reported_by, prepared_by)
  values (r.id, r.home_id, (now() at time zone evg_tz())::date, (now() at time zone evg_tz())::time, 'Medication error',
          left(p_text, 2000), 'Open', auth.uid(), auth.uid())
  returning id into iid;
  nm := coalesce(r.preferred_name, r.first_name) || ' ' || left(coalesce(r.last_name, ''), 1) || '.';
  for ldr in select l from house_leaders(r.home_id) l where l is distinct from auth.uid() loop
    perform notify_now(ldr, '💊 Medication error: ' || nm, left(p_text, 180) || ' — an incident report was started; please complete and review it.',
      '/incidents/' || iid, 'merr:' || iid || ':' || ldr);
  end loop;
  return iid;
end $$;
revoke execute on function med_incident(uuid, text) from public, anon, authenticated;

-- When a dose is signed: Given → take one from the supply; Error → start an incident.
create or replace function med_admin_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare m medications; iid uuid;
begin
  select * into m from medications where id = new.medication_id;
  if new.status = 'Given' and m.supply_count is not null then
    update medications set supply_count = greatest(supply_count - 1, 0) where id = m.id;
  end if;
  if new.status = 'Error' then
    iid := med_incident(new.resident_id, 'Medication error on the MAR: ' || m.name || coalesce(' ' || m.dose, '')
      || coalesce(' (scheduled ' || new.scheduled_time || ')', ' (PRN)') || ' on ' || to_char(new.admin_date, 'Mon DD, YYYY')
      || '. What happened: ' || coalesce(new.reason, '—'));
    update med_administrations set incident_id = iid where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists med_admin_after on med_administrations;
create trigger med_admin_after after insert on med_administrations for each row execute function med_admin_after();

-- Count a controlled medication with a witness. A count that doesn't match starts an incident;
-- the counted number becomes the new supply.
create or replace function record_med_count(p_med uuid, p_counted numeric, p_witness uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m medications; r residents; iid uuid; diff numeric;
begin
  select * into m from medications where id = p_med for update;
  if m.id is null then raise exception 'Medication not found.'; end if;
  if not med_can_touch(m.resident_id) then raise exception 'You can count medications in your own house only.'; end if;
  if p_counted is null or p_counted < 0 then raise exception 'Enter the number you counted.'; end if;
  if p_witness is null or p_witness = auth.uid() then raise exception 'A second staff member must witness the count.'; end if;
  if not exists (select 1 from profiles where id = p_witness and active) then raise exception 'Choose the witness.'; end if;
  select * into r from residents where id = m.resident_id;
  diff := case when m.supply_count is null then 0 else p_counted - m.supply_count end;
  if diff <> 0 then
    if coalesce(trim(p_note), '') = '' then raise exception 'The count doesn''t match (expected %, counted %). Write what you found in the note.', m.supply_count, p_counted; end if;
    iid := med_incident(m.resident_id, 'Controlled medication count does not match: ' || m.name || coalesce(' ' || m.dose, '')
      || '. Expected ' || m.supply_count || ', counted ' || p_counted || ' (' || case when diff < 0 then 'missing ' || abs(diff) else abs(diff) || ' extra' end
      || '). Counted by ' || (select full_name from profiles where id = auth.uid()) || ', witness ' || (select full_name from profiles where id = p_witness)
      || '. Note: ' || p_note);
  end if;
  insert into med_counts (medication_id, resident_id, home_id, kind, expected, counted, counted_by, witness_by, note, incident_id)
  values (m.id, m.resident_id, r.home_id, 'Count', m.supply_count, p_counted, auth.uid(), p_witness, nullif(trim(p_note), ''), iid);
  update medications set supply_count = p_counted where id = m.id;
  return jsonb_build_object('match', diff = 0, 'expected', m.supply_count, 'counted', p_counted, 'incident_id', iid);
end $$;
grant execute on function record_med_count(uuid, numeric, uuid, text) to authenticated;

-- A pharmacy refill arrives: add to the supply.
create or replace function record_med_refill(p_med uuid, p_qty numeric, p_note text default null) returns numeric
language plpgsql security definer set search_path = public as $$
declare m medications; r residents;
begin
  select * into m from medications where id = p_med for update;
  if m.id is null then raise exception 'Medication not found.'; end if;
  if not med_can_touch(m.resident_id) then raise exception 'You can record refills in your own house only.'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 10000 then raise exception 'Enter how many doses arrived.'; end if;
  select * into r from residents where id = m.resident_id;
  insert into med_counts (medication_id, resident_id, home_id, kind, expected, counted, counted_by, note)
  values (m.id, m.resident_id, r.home_id, 'Refill', m.supply_count, coalesce(m.supply_count, 0) + p_qty, auth.uid(), nullif(trim(p_note), ''));
  update medications set supply_count = coalesce(supply_count, 0) + p_qty where id = m.id;
  return coalesce(m.supply_count, 0) + p_qty;
end $$;
grant execute on function record_med_refill(uuid, numeric, text) to authenticated;

-- PRN follow-up: did it work?
create or replace function record_prn_effect(p_admin uuid, p_effect text) returns void
language plpgsql security definer set search_path = public as $$
declare a med_administrations;
begin
  select * into a from med_administrations where id = p_admin for update;
  if a.id is null then raise exception 'That PRN record was not found.'; end if;
  if not med_can_touch(a.resident_id) then raise exception 'You can follow up in your own house only.'; end if;
  if coalesce(trim(p_effect), '') = '' then raise exception 'Write whether it worked.'; end if;
  update med_administrations set prn_effect = left(trim(p_effect), 300), prn_effect_at = now(), prn_effect_by = auth.uid() where id = a.id;
end $$;
grant execute on function record_prn_effect(uuid, text) to authenticated;

-- Staff on shift right now in a house.
create or replace function on_shift_now(p_home uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct s.profile_id from shifts s
   where s.home_id = p_home and s.profile_id is not null
     and now() between ((s.shift_date + s.start_time) at time zone evg_tz())
                   and ((s.shift_date + s.start_time) at time zone evg_tz())
                       + make_interval(secs => mod((extract(epoch from s.end_time) - extract(epoch from s.start_time))::int + 86400, 86400));
$$;
revoke execute on function on_shift_now(uuid) from public, anon, authenticated;

-- Sample / practice / test residents and houses don't send medication alerts (they have pretend MAR times).
create or replace function med_is_practice(p_resident uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from residents r left join homes h on h.id = r.home_id where r.id = p_resident
    and (r.first_name ~* '^(test|practice|sample)\M' or r.last_name ~* '^(test|practice|sample)\M'
         or coalesce(h.name, '') ~* '^(practice|test)\M'));
$$;
revoke execute on function med_is_practice(uuid) from public, anon, authenticated;

-- Every 10 minutes: overdue doses, PRN follow-ups, low supply, controlled counts overdue.
create or replace function med_safety_tick() returns void
language plpgsql security definer set search_path = public as $$
declare d record; who uuid; today date := (now() at time zone evg_tz())::date; nowt time := (now() at time zone evg_tz())::time;
  nm text; hname text;
begin
  -- 1. Scheduled doses more than 60 minutes late today, not signed (resident in care, not away).
  for d in
    select m.id mid, m.name, m.dose, t.tm, r.id rid, r.home_id, coalesce(r.preferred_name, r.first_name) || ' ' || left(coalesce(r.last_name, ''), 1) || '.' rname
      from medications m join residents r on r.id = m.resident_id
      cross join lateral unnest(m.times) t(tm)
     where m.active and not m.is_prn and r.status = 'active' and r.discharge_date is null
       and (r.admission_date is null or r.admission_date <= today)
       and (m.start_date is null or m.start_date <= today) and (m.end_date is null or m.end_date >= today)
       and t.tm ~ '^\d\d:\d\d$' and t.tm::time + interval '60 minutes' <= nowt and t.tm::time >= nowt - interval '6 hours'
       and not exists (select 1 from med_administrations a where a.medication_id = m.id and a.admin_date = today and a.scheduled_time = t.tm)
       and not exists (select 1 from resident_away w where w.resident_id = r.id and w.cancelled_at is null and today between w.away_from and coalesce(w.back_on, today))
       and not med_is_practice(r.id)
  loop
    for who in select x from on_shift_now(d.home_id) x union select l from house_leaders(d.home_id) l loop
      perform notify_now(who, '💊 Dose not signed: ' || d.rname || ' · ' || d.name,
        d.name || coalesce(' ' || d.dose, '') || ' was due at ' || d.tm || ' and is not signed on the MAR. Give it (if still safe) or record why not.',
        '/residents/' || d.rid || '?tab=mar', 'mlate:' || d.mid || ':' || today || ':' || d.tm || ':' || who);
    end loop;
  end loop;

  -- 2. PRN given 45+ minutes ago with no follow-up (last 12 hours).
  for d in
    select a.id, a.given_by, a.resident_id, m.name from med_administrations a join medications m on m.id = a.medication_id
     where m.is_prn and a.status = 'Given' and a.prn_effect is null and a.given_by is not null
       and a.given_at between now() - interval '12 hours' and now() - interval '45 minutes'
       and not med_is_practice(a.resident_id)
  loop
    perform notify(d.given_by, '💊 PRN follow-up: did ' || d.name || ' work?',
      'Record the effect of the PRN you gave (for example "calmer after 30 min", "no change").',
      '/residents/' || d.resident_id || '?tab=mar', 'mprn:' || d.id);
  end loop;

  -- 3. Low supply (once a day per medication).
  for d in
    select m.id mid, m.name, m.supply_count, r.id rid, r.home_id, coalesce(r.preferred_name, r.first_name) || ' ' || left(coalesce(r.last_name, ''), 1) || '.' rname
      from medications m join residents r on r.id = m.resident_id
     where m.active and r.status = 'active' and m.supply_count is not null and m.refill_at is not null and m.supply_count <= m.refill_at
       and not med_is_practice(r.id)
  loop
    for who in select l from house_leaders(d.home_id) l loop
      perform notify(who, '💊 Refill needed: ' || d.rname || ' · ' || d.name,
        'Only ' || d.supply_count || ' doses left. Order the refill from the pharmacy.',
        '/residents/' || d.rid || '?tab=mar', 'mlow:' || d.mid || ':' || today || ':' || who);
    end loop;
  end loop;

  -- 4. Controlled medication not counted for more than 9 hours (each shift change should count).
  for d in
    select m.id mid, m.name, r.id rid, r.home_id, coalesce(r.preferred_name, r.first_name) || ' ' || left(coalesce(r.last_name, ''), 1) || '.' rname,
           (select max(c.created_at) from med_counts c where c.medication_id = m.id and c.kind = 'Count') last_count
      from medications m join residents r on r.id = m.resident_id
     where m.active and m.controlled and r.status = 'active' and r.discharge_date is null
       and not med_is_practice(r.id)
  loop
    if d.last_count is null or d.last_count < now() - interval '9 hours' then
      for who in select x from on_shift_now(d.home_id) x union select l from house_leaders(d.home_id) l loop
        perform notify(who, '🔒 Controlled count due: ' || d.rname || ' · ' || d.name,
          'Count it with a second staff member at shift change. Last count: ' || coalesce(to_char(d.last_count at time zone evg_tz(), 'Mon DD HH24:MI'), 'never') || '.',
          '/residents/' || d.rid || '?tab=mar', 'mcnt:' || d.mid || ':' || to_char(now() at time zone evg_tz(), 'YYYYMMDD') || ':' || (extract(hour from now() at time zone evg_tz())::int / 8) || ':' || who);
      end loop;
    end if;
  end loop;
end $$;
revoke execute on function med_safety_tick() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'evergreen-med-safety';
    perform cron.schedule('evergreen-med-safety', '*/10 * * * *', 'select public.med_safety_tick()');
  end if;
end $$;

select 'medication safety ready' as result;
