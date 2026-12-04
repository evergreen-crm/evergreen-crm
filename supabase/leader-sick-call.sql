-- 📞 A leader records a phoned-in call (mock opening finding 13, Dec 3 2026). Safe to run again.
-- When a staff member phones the Program Coordinator or Manager instead of using the app, the leader presses
-- "Called in" on the shift. It works like the staff member's own "Can't make my shift": the absence is recorded
-- (Payroll decides paid / unpaid), the shift opens, leaders are told, cover is offered, and the staff member gets a note.

create or replace function leader_call_in(p_shift uuid, p_kind text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; s shifts; who text; hrs numeric;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Please sign in again.'; end if;
  if p_kind not in ('Sick', 'Family emergency', 'Other') then raise exception 'Choose a reason: sick, family emergency or other.'; end if;
  select * into s from shifts where id = p_shift for update;
  if s.id is null or s.profile_id is null then raise exception 'That shift has nobody on it (it may already be open).'; end if;
  if not (app_role() = 'admin' or (coalesce(app_level(), 0) >= 3 and coalesce(app_group(), '') = '')
          or (coalesce(app_level(), 0) = 2 and coalesce(app_group(), '') = '' and staff_in_my_houses(s.profile_id))) then
    raise exception 'Only the house''s Program Coordinator, a Program Manager or above can record a call-in.';
  end if;
  if shift_end_ts(s.shift_date, s.start_time, s.end_time) <= now() then raise exception 'That shift has already ended.'; end if;
  if exists (select 1 from time_entries t where t.shift_id = s.id) then raise exception 'They already clocked in for this shift.'; end if;

  select full_name into who from profiles where id = s.profile_id;
  hrs := round((extract(epoch from (shift_start_ts(s.shift_date, s.start_time) - now())) / 3600)::numeric, 1);
  insert into shift_absences (shift_id, profile_id, home_id, shift_date, shift_label, starts_at, kind, status, hours_notice, note)
  values (s.id, s.profile_id, s.home_id, s.shift_date, s.label, shift_start_ts(s.shift_date, s.start_time), p_kind, 'Called in', hrs,
          left(concat_ws(' · ', 'Phoned ' || me.full_name, nullif(trim(p_note), '')), 300))
  on conflict do nothing;
  update shifts set profile_id = null, offered = false, offered_note = null, source = 'changed',
    open_reason = 'Called in (' || lower(p_kind) || ')', cover_needed_at = now(), cover_all_at = null, cover_pm_at = null, cover_doo_at = null
   where id = s.id;
  update shift_pickups set status = 'Cancelled' where shift_id = s.id and status = 'Pending';
  perform notify_now(l, '📞 Called in: ' || shift_words(s.id), coalesce(who, 'Staff') || ' phoned ' || me.full_name || ' (' || lower(p_kind) || ')'
                     || case when hrs < 4 then ' · less than 4 hours’ notice' else '' end || '. The shift is open now — staff who can take it were told.',
                     '/attendance', 'cin:' || s.id || ':' || l)
    from house_leaders(s.home_id) l where l <> me.id;
  perform notify(s.profile_id, 'Your shift was taken off: ' || shift_words(s.id),
    me.full_name || ' recorded your call (' || lower(p_kind) || '). Feel better soon.', '/schedule', 'cinme:' || s.id);
  perform offer_cover(s.id, false);
  return jsonb_build_object('who', who, 'hours_notice', hrs);
end $$;
grant execute on function leader_call_in(uuid, text, text) to authenticated;

select 'leader call-in ready' as result;
