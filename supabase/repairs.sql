-- Repair requests (CRM Gap Review C9, Dec 11 2026). Built on Action items ("Problems to fix"):
-- any staff member reports a repair with a photo → it becomes an action item (category operations, source_key
-- 'repair:…') owned by the house's Program Coordinator (or Program Manager), with a due date from the urgency:
-- safety = today (red), this week = 7 days, when possible = 30 days. When it's fixed, the owner records the cost.
-- Safe to run more than once.

alter table action_items add column if not exists photo_path text;
alter table action_items add column if not exists location   text check (length(location) <= 120);
alter table action_items add column if not exists cost       numeric(10,2) check (cost is null or cost >= 0);
alter table action_items add column if not exists vendor     text check (length(vendor) <= 120);

create or replace function report_repair(p_home uuid, p_title text, p_details text, p_urgency text, p_location text default null, p_photo text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare owner uuid; pm uuid; iid uuid; days int; hn text; me text;
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid() and active and role::text <> 'family') then raise exception 'Please sign in.'; end if;
  if p_home is null or not (p_home = app_home() or coalesce(app_level(), 0) >= 2) then raise exception 'You can report repairs for your own house.'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Say what needs fixing.'; end if;
  days := case p_urgency when 'Safety — fix today' then 0 when 'This week' then 7 when 'When possible' then 30 else null end;
  if days is null then raise exception 'Choose how urgent it is.'; end if;
  -- Owner: the house's Program Coordinator, else its Program Manager, else the person reporting.
  select p.id into owner from profiles p where p.active and p.home_id = p_home and p.level = 2 and p.staff_group is null order by p.full_name limit 1;
  select m.profile_id into pm from manager_homes m join profiles p on p.id = m.profile_id and p.active where m.home_id = p_home limit 1;
  owner := coalesce(owner, pm, auth.uid());
  insert into action_items (source_key, auto, title, details, category, severity, home_id, owner_id, due_date, status, created_by, location, photo_path, link)
  values ('repair:' || gen_random_uuid(), false, left('🔧 ' || trim(p_title), 200), left(coalesce(p_details, ''), 2000), 'operations',
          case when days = 0 then 'red' else 'yellow' end, p_home, owner, (now() at time zone evg_tz())::date + days, 'Open', auth.uid(),
          nullif(trim(p_location), ''), p_photo, '/repairs')
  returning id into iid;
  update action_items set link = '/action-items/' || iid where id = iid;
  select name into hn from homes where id = p_home;
  select full_name into me from profiles where id = auth.uid();
  for owner in select distinct x from (values (owner), (case when days = 0 then pm end)) v(x) where x is not null and x <> auth.uid() loop
    if days = 0 then
      perform notify_now(owner, '🔧 Safety repair today: ' || coalesce(hn, ''), trim(p_title) || coalesce(' (' || nullif(trim(p_location), '') || ')', '') || ' — reported by ' || coalesce(me, 'staff') || '.', '/action-items/' || iid, 'rep:' || iid || ':' || owner);
    else
      perform notify(owner, '🔧 Repair to arrange: ' || coalesce(hn, ''), trim(p_title) || ' · ' || p_urgency || ' — reported by ' || coalesce(me, 'staff') || '.', '/action-items/' || iid, 'rep:' || iid || ':' || owner);
    end if;
  end loop;
  return iid;
end $$;
grant execute on function report_repair(uuid, text, text, text, text, text) to authenticated;

-- The owner (or PM+) records what the repair cost and who did it.
create or replace function set_repair_cost(p_id uuid, p_cost numeric, p_vendor text) returns void
language plpgsql security definer set search_path = public as $$
declare a action_items;
begin
  select * into a from action_items where id = p_id for update;
  if a.id is null or a.source_key not like 'repair:%' then raise exception 'Repair not found.'; end if;
  if not (a.owner_id = auth.uid() or coalesce(app_level(), 0) >= 3 or app_role()::text = 'admin') then raise exception 'Only the person arranging the repair or a manager can enter the cost.'; end if;
  if p_cost is null or p_cost < 0 then raise exception 'Enter the cost (0 if it was free).'; end if;
  update action_items set cost = p_cost, vendor = nullif(trim(p_vendor), ''), updated_at = now() where id = p_id;
end $$;
grant execute on function set_repair_cost(uuid, numeric, text) to authenticated;

-- Photos: private bucket by house. Staff upload into their house; house staff and leaders can see them.
insert into storage.buckets (id, name, public) values ('repairs', 'repairs', false) on conflict (id) do nothing;
drop policy if exists "repairs upload" on storage.objects;
drop policy if exists "repairs read" on storage.objects;
create policy "repairs upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'repairs' and ((storage.foldername(name))[1] = app_home()::text or coalesce(app_level(), 0) >= 2));
create policy "repairs read" on storage.objects for select to authenticated using (
  bucket_id = 'repairs' and ((storage.foldername(name))[1] = app_home()::text or coalesce(app_level(), 0) >= 2 or owner = auth.uid()));

select 'repairs ready' as result;
