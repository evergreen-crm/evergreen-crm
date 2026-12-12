-- Vehicles and mileage (CRM Gap Review B7, Dec 12 2026).
--  · Vehicles: company vehicles with insurance (ICBC) renewal, service due date / km, odometer, status.
--  · Drivers: HR records each driver's licence, driving abstract (within 12 months) and, for own-car use,
--    business-use insurance. Nobody can log a trip or a vehicle check without a valid driver record.
--  · Pre-trip check: a short checklist; a failed item becomes a repair (shows on Repairs) for the house PC;
--    "Unsafe to drive" puts the vehicle out of service and alerts the leaders at once.
--  · Trip log: company vehicle trips (start / end km) and own-car trips. Own-car trips are mileage claims at the
--    CRA rate (73¢/km first 5,000 km in the year, 67¢ after, 2026 — finance can change it), approved like house
--    expenses (PC up to $250, PM, directors, finance) and shown on the payroll report; finance marks them paid.
--  · Daily alerts: insurance renewal, service due, driver licence / abstract / insurance running out.
-- Safe to run more than once (new objects; policies are created once — see the end of the file).

create or replace function can_fleet() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(can_finance() or (coalesce(app_level(), 0) >= 3 and app_group() is null), false);
$$;
grant execute on function can_fleet() to authenticated;

create or replace function can_drivers() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role()::text = 'admin' or coalesce(app_group(), '') = 'hr' or (coalesce(app_level(), 0) >= 4 and app_group() is null), false);
$$;
grant execute on function can_drivers() to authenticated;

create table if not exists vehicles (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(name) between 1 and 80),
  plate            text check (length(plate) <= 12),
  make_model       text check (length(make_model) <= 80),
  year             int check (year between 1990 and 2100),
  seats            int check (seats between 1 and 20),
  home_id          uuid references homes on delete set null,          -- null = shared by all houses
  status           text not null default 'Active' check (status in ('Active', 'Out of service', 'Retired')),
  status_note      text check (length(status_note) <= 300),
  odometer         int not null default 0 check (odometer >= 0),
  insurance_expiry date,
  service_due_date date,
  service_due_km   int check (service_due_km >= 0),
  last_service_date date,
  notes            text check (length(notes) <= 500),
  created_by       uuid references profiles default auth.uid(),
  created_at       timestamptz not null default now()
);

create table if not exists driver_clearances (
  profile_id         uuid primary key references profiles on delete cascade,
  licence_class      text check (length(licence_class) <= 20),
  licence_expiry     date,
  abstract_date      date,
  may_drive_company  boolean not null default true,
  may_use_own_car    boolean not null default false,
  own_insurance_expiry date,                                          -- business-use insurance on the staff member's own car
  notes              text check (length(notes) <= 300),
  verified_by        uuid references profiles default auth.uid(),
  verified_at        timestamptz not null default now()
);

create table if not exists vehicle_checks (
  id          uuid primary key default gen_random_uuid(),
  vehicle_id  uuid not null references vehicles on delete cascade,
  checked_by  uuid not null references profiles default auth.uid(),
  checked_at  timestamptz not null default now(),
  odometer    int check (odometer >= 0),
  failed      text[] not null default '{}',
  unsafe      boolean not null default false,
  note        text check (length(note) <= 500),
  repair_id   uuid references action_items on delete set null
);
create index if not exists vehicle_checks_vehicle on vehicle_checks (vehicle_id, checked_at desc);

create table if not exists fleet_settings (
  id          int primary key default 1 check (id = 1),
  rate_first  numeric(5,3) not null default 0.73 check (rate_first between 0 and 5),
  rate_after  numeric(5,3) not null default 0.67 check (rate_after between 0 and 5),
  tier_km     int not null default 5000 check (tier_km >= 0),
  updated_by  uuid references profiles,
  updated_at  timestamptz not null default now()
);
insert into fleet_settings (id) values (1) on conflict (id) do nothing;

create table if not exists trips (
  id            uuid primary key default gen_random_uuid(),
  driver_id     uuid not null references profiles default auth.uid(),
  home_id       uuid not null references homes,
  trip_date     date not null,
  vehicle_id    uuid references vehicles on delete set null,          -- null = the staff member's own car
  start_km      int check (start_km >= 0),
  end_km        int check (end_km >= 0),
  km            numeric(7,1) not null check (km > 0 and km < 2000),
  purpose       text not null check (length(purpose) between 3 and 300),
  resident_id   uuid references residents on delete set null,
  claim_status  text not null check (claim_status in ('Company vehicle', 'Submitted', 'Approved', 'Rejected', 'Paid')),
  amount        numeric(10,2) check (amount is null or amount >= 0),
  rate_note     text,
  decided_by    uuid references profiles,
  decided_at    timestamptz,
  decision_note text check (length(decision_note) <= 300),
  paid_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists trips_driver on trips (driver_id, trip_date desc);
create index if not exists trips_home on trips (home_id, trip_date desc);
create index if not exists trips_vehicle on trips (vehicle_id, trip_date desc);

alter table vehicles enable row level security;
alter table driver_clearances enable row level security;
alter table vehicle_checks enable row level security;
alter table fleet_settings enable row level security;
alter table trips enable row level security;

-- Is this person cleared to drive? Returns null when yes, otherwise the reason (plain words).
create or replace function driver_problem(p_profile uuid, p_own_car boolean) returns text
language plpgsql stable security definer set search_path = public as $$
declare d driver_clearances; today date := (now() at time zone evg_tz())::date;
begin
  select * into d from driver_clearances where profile_id = p_profile;
  if d.profile_id is null then return 'You don’t have a driver record yet. HR must check your licence and driving abstract before you drive for work.'; end if;
  if d.licence_expiry is null or d.licence_expiry < today then return 'Your driver’s licence on file has expired (or isn’t recorded). Show HR your current licence.'; end if;
  if d.abstract_date is null or d.abstract_date < today - 365 then return 'Your driving abstract on file is more than 12 months old. Give HR a new one.'; end if;
  if p_own_car then
    if not d.may_use_own_car then return 'You aren’t approved to use your own car for work. Ask HR.'; end if;
    if d.own_insurance_expiry is null or d.own_insurance_expiry < today then return 'Your own car’s business-use insurance on file has expired (or isn’t recorded). Show HR your current insurance.'; end if;
  elsif not d.may_drive_company then
    return 'You aren’t approved to drive company vehicles. Ask HR.';
  end if;
  return null;
end $$;
grant execute on function driver_problem(uuid, boolean) to authenticated;

-- Who looks after a vehicle: the PC of its house, else the house PM, else a director.
create or replace function vehicle_keeper(p_home uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.id from profiles p where p_home is not null and p.active and p.home_id = p_home and p.level = 2 and p.staff_group is null order by p.full_name limit 1),
    (select m.profile_id from manager_homes m join profiles p on p.id = m.profile_id and p.active where p_home is not null and m.home_id = p_home limit 1),
    (select p.id from profiles p where p.active and p.level = 4 and p.staff_group is null order by p.full_name limit 1));
$$;

-- People to tell about a vehicle: its house leaders, or the directors for a shared vehicle.
create or replace function vehicle_people(p_home uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select l from house_leaders(p_home) l where p_home is not null
  union
  select id from profiles where p_home is null and active and staff_group is null and level between 3 and 4;
$$;

-- Pre-trip check.
create or replace function record_vehicle_check(p_vehicle uuid, p_odometer int, p_failed text[], p_unsafe boolean, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v vehicles; why text; cid uuid; rid uuid; who uuid; me text; failed text[] := coalesce(p_failed, '{}');
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into v from vehicles where id = p_vehicle for update;
  if v.id is null or v.status = 'Retired' then raise exception 'Vehicle not found.'; end if;
  why := driver_problem(auth.uid(), false);
  if why is not null then raise exception '%', why; end if;
  if p_odometer is not null and p_odometer < v.odometer - 50 then raise exception 'The odometer reading is lower than the last one recorded (% km). Check the number.', v.odometer; end if;
  if (array_length(failed, 1) > 0 or p_unsafe) and coalesce(trim(p_note), '') = '' then raise exception 'Say what’s wrong in the note.'; end if;
  insert into vehicle_checks (vehicle_id, odometer, failed, unsafe, note) values (p_vehicle, p_odometer, failed, coalesce(p_unsafe, false), nullif(trim(p_note), ''))
  returning id into cid;
  if p_odometer is not null and p_odometer > v.odometer then update vehicles set odometer = p_odometer where id = p_vehicle; end if;
  select full_name into me from profiles where id = auth.uid();
  if array_length(failed, 1) > 0 or p_unsafe then
    insert into action_items (source_key, auto, title, details, category, severity, home_id, owner_id, due_date, status, created_by, location)
    values ('repair:vehicle:' || cid, false, left('🚐 ' || v.name || ': ' || coalesce(array_to_string(failed, ', '), 'unsafe'), 200),
            left(coalesce(p_note, '') || ' — pre-trip check by ' || coalesce(me, 'staff'), 2000), 'operations',
            case when p_unsafe then 'red' else 'yellow' end, v.home_id, vehicle_keeper(v.home_id),
            (now() at time zone evg_tz())::date + case when p_unsafe then 0 else 7 end, 'Open', auth.uid(), left(v.name || coalesce(' (' || v.plate || ')', ''), 120))
    returning id into rid;
    update action_items set link = '/action-items/' || rid where id = rid;
    update vehicle_checks set repair_id = rid where id = cid;
    if p_unsafe then
      update vehicles set status = 'Out of service', status_note = left('Unsafe at pre-trip check: ' || trim(p_note), 300) where id = p_vehicle;
    end if;
    for who in select x from vehicle_people(v.home_id) x where x <> auth.uid() loop
      if p_unsafe then
        perform notify_now(who, '🚐 Vehicle out of service: ' || v.name, coalesce(me, 'Staff') || ': ' || trim(p_note), '/vehicles', 'vck:' || cid || ':' || who);
      else
        perform notify(who, '🚐 Vehicle problem: ' || v.name, array_to_string(failed, ', ') || ' — ' || trim(p_note), '/action-items/' || rid, 'vck:' || cid || ':' || who);
      end if;
    end loop;
  end if;
  return cid;
end $$;
grant execute on function record_vehicle_check(uuid, int, text[], boolean, text) to authenticated;

-- Log a trip. Company vehicle: start and end km. Own car: km → a mileage claim at the CRA rate.
create or replace function log_trip(p_vehicle uuid, p_home uuid, p_date date, p_start int, p_end int, p_km numeric, p_purpose text, p_resident uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v vehicles; why text; s fleet_settings; prior numeric; first numeric; amt numeric; kms numeric; tid uuid; who uuid; me text; hn text;
        today date := (now() at time zone evg_tz())::date;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_home is null or not (p_home = app_home() or coalesce(app_level(), 0) >= 2 or app_role()::text = 'admin') then raise exception 'Log trips for your own house.'; end if;
  if p_date is null or p_date > today then raise exception 'The trip date can’t be in the future.'; end if;
  if p_date < today - 60 then raise exception 'Trips must be logged within 60 days.'; end if;
  if coalesce(length(trim(p_purpose)), 0) < 3 then raise exception 'Say what the trip was for (no full names — initials are fine).'; end if;
  why := driver_problem(auth.uid(), p_vehicle is null);
  if why is not null then raise exception '%', why; end if;
  if p_vehicle is not null then
    select * into v from vehicles where id = p_vehicle for update;
    if v.id is null or v.status = 'Retired' then raise exception 'Vehicle not found.'; end if;
    if v.status = 'Out of service' then raise exception '% is out of service — don’t drive it.', v.name; end if;
    if p_start is null or p_end is null or p_end <= p_start then raise exception 'Enter the odometer at the start and at the end (end higher than start).'; end if;
    if p_end - p_start >= 2000 then raise exception 'That’s more than 2,000 km. Check the odometer numbers.'; end if;
    kms := p_end - p_start;
    insert into trips (home_id, trip_date, vehicle_id, start_km, end_km, km, purpose, resident_id, claim_status)
    values (p_home, p_date, p_vehicle, p_start, p_end, kms, trim(p_purpose), p_resident, 'Company vehicle') returning id into tid;
    if p_end > v.odometer then update vehicles set odometer = p_end where id = p_vehicle; end if;
  else
    if p_km is null or p_km <= 0 or p_km >= 2000 then raise exception 'Enter the kilometres driven.'; end if;
    select * into s from fleet_settings where id = 1;
    select coalesce(sum(km), 0) into prior from trips where driver_id = auth.uid() and vehicle_id is null
      and claim_status in ('Submitted', 'Approved', 'Paid') and extract(year from trip_date) = extract(year from p_date);
    first := greatest(0, least(p_km, s.tier_km - prior));
    amt := round(first * s.rate_first + (p_km - first) * s.rate_after, 2);
    insert into trips (home_id, trip_date, km, purpose, resident_id, claim_status, amount, rate_note)
    values (p_home, p_date, round(p_km, 1), trim(p_purpose), p_resident, 'Submitted', amt,
            case when first = p_km then to_char(s.rate_first * 100, 'FM990.0') || '¢/km'
                 when first = 0 then to_char(s.rate_after * 100, 'FM990.0') || '¢/km (over ' || s.tier_km || ' km this year)'
                 else trim_scale(first) || ' km at ' || to_char(s.rate_first * 100, 'FM990.0') || '¢ + ' || trim_scale(p_km - first) || ' km at ' || to_char(s.rate_after * 100, 'FM990.0') || '¢' end)
    returning id into tid;
    select full_name into me from profiles where id = auth.uid();
    select name into hn from homes where id = p_home;
    for who in select l from house_leaders(p_home) l where l is distinct from auth.uid() loop
      perform notify(who, '🚗 Mileage to approve: $' || to_char(amt, 'FM999,990.00') || ' · ' || coalesce(hn, ''),
        coalesce(me, 'Staff') || ' · ' || round(p_km, 1) || ' km · ' || trim(p_purpose), '/trips', 'trip:' || tid || ':' || who);
    end loop;
  end if;
  return tid;
end $$;
grant execute on function log_trip(uuid, uuid, date, int, int, numeric, text, uuid) to authenticated;

-- Approve / reject a mileage claim (same limits as house expenses), or mark it paid (finance).
create or replace function decide_trip(p_id uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare t trips;
begin
  select * into t from trips where id = p_id for update;
  if t.id is null or t.vehicle_id is not null then raise exception 'Mileage claim not found.'; end if;
  if p_decision in ('Approved', 'Rejected') then
    if t.driver_id = auth.uid() then raise exception 'You can’t approve your own mileage.'; end if;
    if t.claim_status <> 'Submitted' then raise exception 'This claim was already decided.'; end if;
    if not can_approve_expense(t.home_id, t.amount) then
      raise exception 'You can’t approve this one. A Program Coordinator approves up to $250 for their house; the Program Manager or a director approves more.';
    end if;
    if p_decision = 'Rejected' and coalesce(trim(p_note), '') = '' then raise exception 'Give a reason for rejecting it.'; end if;
    update trips set claim_status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
    perform notify(t.driver_id, case when p_decision = 'Approved' then '✅ Mileage approved' else '❌ Mileage not approved' end,
      '$' || to_char(t.amount, 'FM999,990.00') || ' · ' || t.km || ' km · ' || to_char(t.trip_date, 'Mon DD') || coalesce(' — ' || nullif(trim(p_note), ''), ''), '/trips', 'tripd:' || p_id);
  elsif p_decision = 'Paid' then
    if not can_finance() then raise exception 'Only finance marks mileage as paid.'; end if;
    if t.claim_status <> 'Approved' then raise exception 'Only approved mileage is paid.'; end if;
    update trips set claim_status = 'Paid', paid_at = now() where id = p_id;
  else
    raise exception 'Unknown decision.';
  end if;
end $$;
grant execute on function decide_trip(uuid, text, text) to authenticated;

-- Finance: mark all approved mileage up to a date as paid (after payroll).
create or replace function mark_mileage_paid(p_to date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not can_finance() then raise exception 'Only finance marks mileage as paid.'; end if;
  update trips set claim_status = 'Paid', paid_at = now() where claim_status = 'Approved' and vehicle_id is null and trip_date <= p_to;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function mark_mileage_paid(date) to authenticated;

-- Daily alerts (8:20 am Pacific): insurance, service, driver records.
create or replace function fleet_tick() returns int
language plpgsql security definer set search_path = public as $$
declare v record; d record; who uuid; n int := 0; today date := (now() at time zone evg_tz())::date;
begin
  for v in select * from vehicles where status <> 'Retired' and name !~* '^(test|practice|sample)' loop
    if v.insurance_expiry is not null and v.insurance_expiry <= today + 30 then
      for who in select x from vehicle_people(v.home_id) x loop
        perform notify(who, case when v.insurance_expiry < today then '⛔ Vehicle insurance EXPIRED: ' else '🚐 Insurance renews soon: ' end || v.name,
          'ICBC insurance ' || case when v.insurance_expiry < today then 'expired ' else 'runs out ' end || to_char(v.insurance_expiry, 'Mon DD, YYYY') || '. Renew it and update the date on Vehicles.',
          '/vehicles', 'flins:' || v.id || ':' || v.insurance_expiry || ':' || (v.insurance_expiry < today) || ':' || who);
        n := n + 1;
      end loop;
    end if;
    if (v.service_due_date is not null and v.service_due_date <= today + 14) or (v.service_due_km is not null and v.odometer >= v.service_due_km - 500) then
      for who in select x from vehicle_people(v.home_id) x loop
        perform notify(who, '🔧 Service due: ' || v.name,
          'Due ' || coalesce(to_char(v.service_due_date, 'Mon DD'), '') || case when v.service_due_km is not null then ' / at ' || v.service_due_km || ' km (now ' || v.odometer || ' km)' else '' end || '. Book it and update Vehicles.',
          '/vehicles', 'flsvc:' || v.id || ':' || coalesce(v.service_due_date::text, '') || ':' || coalesce(v.service_due_km::text, '') || ':' || who);
        n := n + 1;
      end loop;
    end if;
  end loop;
  for d in select c.*, p.full_name from driver_clearances c join profiles p on p.id = c.profile_id and p.active
           where c.licence_expiry <= today + 30 or c.abstract_date <= today - 335 or (c.may_use_own_car and c.own_insurance_expiry <= today + 30) loop
    for who in select d.profile_id union select id from profiles where active and staff_group = 'hr' loop
      perform notify(who, '🪪 Driver record needs updating: ' || d.full_name,
        concat_ws(' · ',
          case when d.licence_expiry <= today + 30 then 'licence ' || to_char(d.licence_expiry, 'Mon DD') end,
          case when d.abstract_date <= today - 335 then 'abstract from ' || to_char(d.abstract_date, 'Mon DD, YYYY') || ' (needed every 12 months)' end,
          case when d.may_use_own_car and d.own_insurance_expiry <= today + 30 then 'own-car insurance ' || to_char(d.own_insurance_expiry, 'Mon DD') end),
        '/drivers', 'fldrv:' || d.profile_id || ':' || coalesce(d.licence_expiry::text, '') || ':' || coalesce(d.abstract_date::text, '') || ':' || coalesce(d.own_insurance_expiry::text, '') || ':' || who);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function fleet_tick() from public, anon, authenticated;
revoke execute on function vehicle_keeper(uuid) from public, anon;
revoke execute on function vehicle_people(uuid) from public, anon;
revoke execute on function record_vehicle_check(uuid, int, text[], boolean, text) from public, anon;
revoke execute on function log_trip(uuid, uuid, date, int, int, numeric, text, uuid) from public, anon;
revoke execute on function decide_trip(uuid, text, text) from public, anon;
revoke execute on function mark_mileage_paid(date) from public, anon;
revoke execute on function driver_problem(uuid, boolean) from public, anon;
revoke execute on function can_fleet() from public, anon;
revoke execute on function can_drivers() from public, anon;

select cron.schedule('evergreen-fleet-daily', '20 15 * * *', 'select fleet_tick()');

-- Audit trail.
create trigger audit_vehicles after insert or update or delete on vehicles for each row execute function write_audit();
create trigger audit_driver_clearances after insert or update or delete on driver_clearances for each row execute function write_audit();
create trigger audit_trips after insert or update or delete on trips for each row execute function write_audit();
create trigger audit_fleet_settings after update on fleet_settings for each row execute function write_audit();

-- Who sees what. Writes to checks and trips go only through the functions above.
create policy "vehicles see" on vehicles for select to authenticated using (coalesce(app_role()::text, '') <> 'family');
create policy "vehicles manage" on vehicles for all to authenticated using (can_fleet()) with check (can_fleet());
create policy "drivers see" on driver_clearances for select to authenticated using (profile_id = auth.uid() or can_drivers() or can_fleet());
create policy "drivers manage" on driver_clearances for all to authenticated using (can_drivers()) with check (can_drivers());
create policy "checks see" on vehicle_checks for select to authenticated using (checked_by = auth.uid() or can_fleet()
  or exists (select 1 from vehicles v where v.id = vehicle_id and (v.home_id is null or can_see_house_money(v.home_id))));
create policy "fleet settings see" on fleet_settings for select to authenticated using (true);
create policy "fleet settings set" on fleet_settings for update to authenticated using (can_finance()) with check (can_finance());
create policy "trips see" on trips for select to authenticated using (driver_id = auth.uid() or can_fleet() or can_see_house_money(home_id));

select 'vehicles and mileage ready' as result;
