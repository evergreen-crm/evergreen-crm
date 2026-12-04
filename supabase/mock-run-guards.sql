-- 🛡️ Guards from the mock opening (Dec 3 2026, findings 2, 3, 17, 18). Safe to run again.
--  * Medication doses can't be signed before the medication's start date, after its end date,
--    or before the person's admission date (this also keeps the house board and the MAR in step).
--  * Daily notes can't be written for a day before the person's admission date.
--  * A staff member can't be put on a shift before their hire date.
--  * Opening checklist items tagged MCFD or legal need proof to be ticked done: a file, or a note on where the proof is.
--  * Opening documents can't be Approved or Submitted to MCFD without a file or a link.
--  * A youth / adult requirement can't be marked Complete without a note on the proof.
-- Records already saved are not changed.

-- Doses
create or replace function guard_med_dates() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record; adm date;
begin
  select name, start_date, end_date into m from medications where id = new.medication_id;
  select admission_date into adm from residents where id = new.resident_id;
  if adm is not null and new.admin_date < adm then
    raise exception 'Not admitted yet: doses can be signed from the admission date, %.', to_char(adm, 'Mon DD, YYYY');
  end if;
  if m.start_date is not null and new.admin_date < m.start_date then
    raise exception '% starts on %. Doses can''t be signed before then.', m.name, to_char(m.start_date, 'Mon DD, YYYY');
  end if;
  if m.end_date is not null and new.admin_date > m.end_date then
    raise exception '% ended on %. Doses can''t be signed after then.', m.name, to_char(m.end_date, 'Mon DD, YYYY');
  end if;
  return new;
end $$;
drop trigger if exists med_admin_dates on med_administrations;
create trigger med_admin_dates before insert or update of admin_date, medication_id on med_administrations
  for each row execute function guard_med_dates();

-- Daily notes
create or replace function guard_note_dates() returns trigger
language plpgsql security definer set search_path = public as $$
declare adm date;
begin
  if new.resident_id is null then return new; end if;
  select admission_date into adm from residents where id = new.resident_id;
  if adm is not null and new.note_date < adm then
    raise exception 'Not admitted yet: daily notes start on the admission date, %.', to_char(adm, 'Mon DD, YYYY');
  end if;
  return new;
end $$;
drop trigger if exists shift_notes_dates on shift_notes;
create trigger shift_notes_dates before insert or update of note_date, resident_id on shift_notes
  for each row execute function guard_note_dates();

-- Shifts
create or replace function guard_shift_hire() returns trigger
language plpgsql security definer set search_path = public as $$
declare hired date; nm text;
begin
  if new.profile_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.profile_id is not distinct from old.profile_id and new.shift_date is not distinct from old.shift_date then return new; end if;
  select d.hire_date, p.full_name into hired, nm from profiles p left join staff_details d on d.profile_id = p.id where p.id = new.profile_id;
  if hired is not null and new.shift_date < hired then
    raise exception '% starts work on %. Pick a shift on or after that date.', coalesce(nm, 'This staff member'), to_char(hired, 'Mon DD, YYYY');
  end if;
  return new;
end $$;
drop trigger if exists shifts_hire_date on shifts;
create trigger shifts_hire_date before insert or update of profile_id, shift_date on shifts
  for each row execute function guard_shift_hire();

-- Opening checklist: MCFD and legal items need proof
create or replace function guard_checklist_proof() returns trigger
language plpgsql security definer set search_path = public as $$
declare tg text;
begin
  if new.done_on is null or (tg_op = 'UPDATE' and old.done_on is not null) then return new; end if;
  select tag into tg from launch_checklist_template where code = new.code;
  if tg in ('MCFD', 'LAW') and new.file_path is null and length(trim(coalesce(new.note, ''))) < 10 then
    raise exception 'Proof needed: upload a file for this item, or write where the proof is (for example: "Site visit report from MCFD, emailed Feb 3").';
  end if;
  return new;
end $$;
drop trigger if exists launch_checklist_proof on launch_checklist;
create trigger launch_checklist_proof before insert or update on launch_checklist
  for each row execute function guard_checklist_proof();

-- Opening documents
create or replace function guard_document_proof() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('Approved', 'Submitted to MCFD') and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and new.file_path is null and nullif(trim(coalesce(new.file_link, '')), '') is null then
    raise exception 'Upload the document or paste its link before marking it %.', new.status;
  end if;
  return new;
end $$;
drop trigger if exists launch_documents_proof on launch_documents;
create trigger launch_documents_proof before insert or update on launch_documents
  for each row execute function guard_document_proof();

-- Youth / adult requirements
create or replace function guard_requirement_proof() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Complete' and (tg_op = 'INSERT' or old.status is distinct from 'Complete')
     and length(trim(coalesce(new.notes, ''))) < 5 then
    raise exception 'Write the proof before marking it Complete (where the document is, or who signed).';
  end if;
  return new;
end $$;
drop trigger if exists resident_requirements_proof on resident_requirements;
create trigger resident_requirements_proof before insert or update on resident_requirements
  for each row execute function guard_requirement_proof();

select 'mock-run guards ready' as result;

-- Employee numbers go up by 1 (finding: they skipped by 2). An "insert … on conflict update" of a person who
-- already has staff details used to take a new number before the conflict was found. Re-use theirs instead.
create or replace function public.set_employee_no()
returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if new.employee_seq is null and tg_op = 'INSERT' then
    select employee_seq into new.employee_seq from staff_details where profile_id = new.profile_id;
  end if;
  if new.employee_seq is null then new.employee_seq := nextval('employee_no_seq'); end if;
  v := build_employee_no(new.profile_id, new.hire_date, new.program, new.employee_seq);
  if tg_op = 'UPDATE' and old.employee_no is distinct from v and old.employee_no is not null then
    new.employee_no_previous := old.employee_no;
  end if;
  new.employee_no := v;
  return new;
end $$;

-- A new opening plan copied from another one shows who made it, not the old plan's "Submitted by".
create or replace function public.launch_plan_submitter() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  select full_name into nm from profiles where id = auth.uid();
  if nm is not null then new.submitted_by := nm; new.submission_date := null; end if;
  return new;
end $$;
drop trigger if exists launch_plans_submitter on launch_plans;
create trigger launch_plans_submitter before insert on launch_plans for each row execute function launch_plan_submitter();
