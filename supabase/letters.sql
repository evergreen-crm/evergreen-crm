-- Letters centre (Roles plan Phase C, Nov 29 2026): letters to staff made from the staff record – probation
-- confirmation, promotion / position change, pay change, employment verification, end of employment, board
-- appointment. HR, Program Managers and above make, edit and send them for e-signature (sign_requests).
-- Staff see their own letters and can ask for an employment verification letter. Safe to run more than once.

create table if not exists staff_letters (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references profiles(id) on delete cascade,
  kind            text not null check (kind in ('probation_confirm', 'position_change', 'pay_change', 'verification', 'end_of_employment', 'board_appointment')),
  title           text not null check (length(title) <= 200),
  body            text not null default '' check (length(body) <= 20000),
  details         jsonb not null default '{}',
  status          text not null default 'Draft' check (status in ('Requested', 'Draft', 'Sent', 'Issued', 'Cancelled')),
  source_key      text unique,                 -- automatic drafts: one per event (e.g. probation:<id>)
  sign_request_id uuid references sign_requests(id) on delete set null,
  file_path       text,
  requested_note  text check (length(requested_note) <= 500),
  created_by      uuid references profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  sent_at         timestamptz
);
create index if not exists staff_letters_person on staff_letters (profile_id, created_at desc);

-- Who makes letters: HR, Program Manager and up, Administrator.
create or replace function can_issue_letters() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app_role()::text = 'admin', false) or coalesce(app_level(), 0) >= 3 or coalesce(app_group(), '') = 'hr';
$$;
grant execute on function can_issue_letters() to authenticated;
revoke execute on function can_issue_letters() from anon;

alter table staff_letters enable row level security;
drop policy if exists letters_read on staff_letters;
drop policy if exists letters_write on staff_letters;
drop policy if exists letters_change on staff_letters;
drop policy if exists letters_request on staff_letters;
create policy letters_read on staff_letters for select using (profile_id = auth.uid() or can_issue_letters());
create policy letters_write on staff_letters for insert with check (can_issue_letters() and profile_id <> auth.uid());
create policy letters_change on staff_letters for update using (can_issue_letters() and profile_id <> auth.uid()) with check (can_issue_letters() and profile_id <> auth.uid());

-- A staff member asks for an employment verification letter (one open request at a time).
create or replace function request_verification_letter(note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nid uuid;
begin
  if me is null then raise exception 'Please sign in.'; end if;
  if exists (select 1 from staff_letters where profile_id = me and kind = 'verification' and status in ('Requested', 'Draft')) then
    raise exception 'You already have a request open. HR will send it soon.';
  end if;
  insert into staff_letters (profile_id, kind, title, status, requested_note, created_by)
  values (me, 'verification', 'Employment verification letter', 'Requested', left(nullif(trim(note), ''), 500), me) returning id into nid;
  return nid;
end $$;
revoke execute on function request_verification_letter(text) from public, anon;
grant execute on function request_verification_letter(text) to authenticated;

drop trigger if exists audit_staff_letters on staff_letters;
create trigger audit_staff_letters after insert or update or delete on staff_letters for each row execute function write_audit();

select 'staff_letters ready' as result;

-- Nov 29 2026 (Melvin): staff can ask for an employment letter once they have worked 3 months. They choose what it
-- is for (general / bank, mortgage or rental / immigration) and whether their pay and hours may be shown.
drop function if exists request_verification_letter(text);
create or replace function request_verification_letter(note text, purpose text default 'general', include_pay boolean default false, include_hours boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nid uuid; hired date;
begin
  if me is null then raise exception 'Please sign in.'; end if;
  select hire_date into hired from staff_details where profile_id = me;
  if hired is not null and hired > (current_date - interval '3 months')::date then
    raise exception 'Employment letters are available after 3 months of work – from %.', to_char(hired + interval '3 months', 'FMMonth FMDD, YYYY');
  end if;
  if exists (select 1 from staff_letters where profile_id = me and kind = 'verification' and status in ('Requested', 'Draft')) then
    raise exception 'You already have a request open. HR will send it soon.';
  end if;
  insert into staff_letters (profile_id, kind, title, status, requested_note, created_by, details)
  values (me, 'verification', 'Employment verification letter', 'Requested', left(nullif(trim(note), ''), 500), me,
          jsonb_build_object('purpose', case when purpose in ('general', 'bank', 'immigration') then purpose else 'general' end,
                             'includePay', coalesce(include_pay, false), 'includeHours', coalesce(include_hours, true)))
  returning id into nid;
  return nid;
end $$;
revoke execute on function request_verification_letter(text, text, boolean, boolean) from public, anon;
grant execute on function request_verification_letter(text, text, boolean, boolean) to authenticated;
