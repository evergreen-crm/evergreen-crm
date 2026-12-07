-- Coordinator / manager cover by SWAP (not extra hours), overtime approval by Program Managers, and the
-- approver's tick. Plan agreed with Melvin, Dec 7 2026.
--   * A Program Coordinator or Program Manager covers an open youth-worker shift by swapping one of their
--     office days that week (the office day is cut by the shift's hours), so their week stays at 40 – no overtime.
--   * Limits: shifts of 8 hours or less, at most 2 swaps a week, one swap per office day, office day Mon–Fri
--     in the same Sunday–Saturday week, today or later.
--   * Time entries keep the overtime decision: ot_hours, ot_reason, ot_by, ot_at (the audit trigger logs them).
--   * Nobody approves their own hours. Only a Program Manager or above (or the administrator) can approve overtime.
--   * Program Coordinators can approve hours without overtime for their own house.
-- Safe to run more than once.

alter table time_entries add column if not exists ot_hours numeric(6,2);
alter table time_entries add column if not exists ot_reason text check (ot_reason is null or length(ot_reason) <= 300);
alter table time_entries add column if not exists ot_by uuid references profiles;
alter table time_entries add column if not exists ot_at timestamptz;

-- Guard: no self-approval; overtime decisions only by Program Manager+ / admin.
create or replace function time_entries_approval_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss boolean := coalesce(app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and app_group() is null), false);
begin
  if auth.uid() is null then return new; end if;               -- server jobs / SQL editor
  if new.approved_at is not null and old.approved_at is null then
    if new.profile_id = auth.uid() then raise exception 'You can’t approve your own hours. A Program Manager approves them.'; end if;
    if coalesce(new.ot_hours, 0) > 0 and not boss then raise exception 'This shift has overtime. Only a Program Manager or above can approve overtime.'; end if;
    if coalesce(new.ot_hours, 0) > 0 and coalesce(trim(new.ot_reason), '') = '' then raise exception 'Give a reason for approving overtime.'; end if;
  end if;
  if (new.ot_reason is distinct from old.ot_reason or new.ot_by is distinct from old.ot_by) and not boss then
    raise exception 'Only a Program Manager or above can approve overtime.';
  end if;
  return new;
end $$;
drop trigger if exists time_entries_approval_guard on time_entries;
create trigger time_entries_approval_guard before update on time_entries for each row execute function time_entries_approval_guard();

-- Program Coordinators approve hours for their own house (not their own).
drop policy if exists "pc time approve" on time_entries;
create policy "pc time approve" on time_entries for update to authenticated
  using (app_group() is null and coalesce(app_level(), 0) = 2 and home_id is not null and home_id = app_home() and profile_id <> auth.uid())
  with check (app_group() is null and coalesce(app_level(), 0) = 2 and home_id = app_home() and profile_id <> auth.uid());

-- ---------- Office-day swaps ----------
create table if not exists leader_swaps (
  id               uuid primary key default gen_random_uuid(),
  shift_id         uuid references shifts on delete set null,
  profile_id       uuid not null references profiles,
  home_id          uuid references homes,
  shift_date       date not null,
  shift_label      text,
  shift_hours      numeric(5,2) not null,
  office_date      date not null,
  office_hours_cut numeric(5,2) not null,
  status           text not null default 'Planned' check (status in ('Planned', 'Cancelled')),
  created_by       uuid references profiles default auth.uid(),
  created_at       timestamptz not null default now(),
  cancelled_by     uuid references profiles,
  cancelled_at     timestamptz
);
create index if not exists leader_swaps_person_week on leader_swaps (profile_id, shift_date);
alter table leader_swaps enable row level security;
drop policy if exists "swaps see" on leader_swaps;
create policy "swaps see" on leader_swaps for select to authenticated using (
  profile_id = auth.uid() or app_role() in ('admin', 'manager') or app_group() = 'payroll'
  or (app_group() is null and coalesce(app_level(), 0) = 2 and home_id = app_home()));
drop trigger if exists audit_leader_swaps on leader_swaps;
create trigger audit_leader_swaps after insert or update or delete on leader_swaps for each row execute function write_audit();

-- Cover an open shift with an office-day swap. p_profile: the coordinator/manager who covers (default: me).
-- p_office: the office day to cut (default: the shift's own day if it is a weekday, else the nearest weekday).
create or replace function leader_cover(p_shift uuid, p_profile uuid default null, p_office date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; who profiles; s shifts; hrs numeric; wk0 date; n int; od date; why text; d date; hname text;
  boss boolean := coalesce(app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and app_group() is null), false);
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Please sign in again.'; end if;
  select * into who from profiles where id = coalesce(p_profile, me.id) and active;
  if who.id is null then raise exception 'Choose who will cover.'; end if;
  if not (who.role = 'admin' or (coalesce(who.level, 0) between 2 and 4 and who.staff_group is null)) then
    raise exception 'Only a Program Coordinator, Program Manager or Director can cover with an office-day swap.';
  end if;
  select * into s from shifts where id = p_shift for update;
  if s.id is null or s.shift_date < current_date then raise exception 'That shift is no longer available.'; end if;
  if s.profile_id is not null and not coalesce(s.offered, false) then raise exception 'Someone already has this shift.'; end if;
  if who.id <> me.id and not boss then raise exception 'Only a Program Manager or above can put someone else on a swap.'; end if;
  if not boss and not coalesce(coalesce(app_level(), 0) = 2 and app_group() is null and s.home_id = app_home(), false) then
    raise exception 'You can cover shifts in your own house. A Program Manager can cover any house.';
  end if;

  hrs := round((extract(epoch from (s.end_time - s.start_time + case when s.end_time <= s.start_time then interval '1 day' else interval '0' end)) / 3600)::numeric, 2);
  if hrs > 8 then
    raise exception 'This shift is % hours. Covering more than 8 hours in a day is overtime for a coordinator — use relief staff, or a Program Manager approves overtime.', hrs;
  end if;

  wk0 := s.shift_date - extract(dow from s.shift_date)::int;        -- Sunday
  select count(*) into n from leader_swaps where profile_id = who.id and status = 'Planned' and shift_date between wk0 and wk0 + 6;
  if n >= 2 then raise exception '% already has 2 swap shifts that week (the limit). Office work and supervision need the rest of the week.', who.full_name; end if;

  if p_office is not null then
    od := p_office;
    if od not between wk0 and wk0 + 6 then raise exception 'The office day must be in the same week (Sunday to Saturday) as the shift, or it becomes overtime.'; end if;
    if extract(dow from od) in (0, 6) then raise exception 'Choose a weekday office day (Monday to Friday).'; end if;
    if od < current_date then raise exception 'That office day has already passed.'; end if;
    if exists (select 1 from leader_swaps where profile_id = who.id and status = 'Planned' and office_date = od) then
      raise exception 'That office day is already cut for another swap. Choose another day.';
    end if;
  else
    -- The shift's own day first (a weekday office day becomes the shift), then later in the week, then earlier.
    for d in select x::date from generate_series(wk0 + 1, wk0 + 5, interval '1 day') x
             order by (x::date = s.shift_date) desc, (x::date > s.shift_date) desc, abs(x::date - s.shift_date) loop
      if d >= current_date and not exists (select 1 from leader_swaps where profile_id = who.id and status = 'Planned' and office_date = d) then
        od := d; exit;
      end if;
    end loop;
    if od is null then
      raise exception 'No office day is left in that week to swap, so this would be overtime. Use relief staff, or a Program Manager approves overtime.';
    end if;
  end if;

  why := shift_fit(who.id, p_shift);
  if why is not null then raise exception '%', why; end if;

  update shift_pickups set status = 'Cancelled' where shift_id = s.id and status = 'Pending';
  update shifts set profile_id = who.id, offered = false, offered_note = null, open_reason = null, source = 'changed',
    notes = left(concat_ws(' · ', nullif(notes, ''), 'Coordinator swap: office day ' || to_char(od, 'Dy Mon DD') || ' cut by ' || hrs || ' h'), 500)
   where id = s.id;
  insert into leader_swaps (shift_id, profile_id, home_id, shift_date, shift_label, shift_hours, office_date, office_hours_cut, created_by)
  values (s.id, who.id, s.home_id, s.shift_date, s.label, hrs, od, hrs, me.id);

  select name into hname from homes where id = s.home_id;
  if who.id <> me.id then
    perform notify(who.id, '🔁 You’re covering: ' || shift_words(s.id),
      me.full_name || ' put you on this shift as a swap. Your office day ' || to_char(od, 'Dy Mon DD') || ' is cut by ' || hrs || ' h, so your week stays at 40.',
      '/my-week', 'lsw:' || s.id || ':' || who.id);
  end if;
  perform notify(l, '✅ Open shift covered by a swap: ' || shift_words(s.id),
      who.full_name || ' covers it · office day ' || to_char(od, 'Dy Mon DD') || ' cut by ' || hrs || ' h · ' || coalesce(hname, ''),
      '/schedule?tab=open', 'lswl:' || s.id || ':' || l)
    from house_leaders(s.home_id) l where l <> me.id and l <> who.id;
  return jsonb_build_object('who', who.full_name, 'office_date', od, 'hours', hrs);
end $$;
grant execute on function leader_cover(uuid, uuid, date) to authenticated;

-- Undo a swap (the person or a Program Manager+): the shift opens again.
create or replace function cancel_leader_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w leader_swaps;
begin
  select * into w from leader_swaps where id = p_id for update;
  if w.id is null or w.status <> 'Planned' then raise exception 'That swap is no longer planned.'; end if;
  if not coalesce(w.profile_id = auth.uid() or app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and app_group() is null), false) then
    raise exception 'Only the person covering or a Program Manager can cancel this swap.';
  end if;
  if w.shift_date < current_date then raise exception 'That shift has passed.'; end if;
  if exists (select 1 from time_entries where shift_id = w.shift_id) then raise exception 'They already clocked in for this shift.'; end if;
  update leader_swaps set status = 'Cancelled', cancelled_by = auth.uid(), cancelled_at = now() where id = p_id;
  update shifts set profile_id = null, source = 'changed', open_reason = 'Coordinator swap cancelled', cover_needed_at = now()
   where id = w.shift_id and profile_id = w.profile_id;
  perform offer_cover(w.shift_id, false);
end $$;
grant execute on function cancel_leader_swap(uuid) to authenticated;

-- Every finished shift of the given people in a window, for the overtime check before approval
-- (a coordinator only sees their own house's entries, but overtime counts hours in every house).
create or replace function hours_for_overtime(p_people uuid[], p_from timestamptz, p_to timestamptz)
returns table (id uuid, profile_id uuid, clock_in timestamptz, clock_out timestamptz, break_minutes int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(app_role() in ('admin', 'manager') or (coalesce(app_level(), 0) = 2 and app_group() is null) or coalesce(app_group(), '') = 'payroll', false) then
    raise exception 'Not allowed.';
  end if;
  return query select t.id, t.profile_id, t.clock_in, t.clock_out, t.break_minutes::int from time_entries t
    where t.profile_id = any(p_people) and t.clock_in between p_from and p_to and t.clock_out is not null;
end $$;
grant execute on function hours_for_overtime(uuid[], timestamptz, timestamptz) to authenticated;

select 'leader cover + overtime approval ready' as result;
