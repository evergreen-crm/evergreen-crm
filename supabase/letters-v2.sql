-- Letters v2 (Dec 1, 2026 – Melvin):
--  A. A staff member's own manager makes their employment letter, issued at once, signed "Human Resources Team"
--     with a digital seal and a verification code (anyone can confirm it at /verify/letter/<code>).
--  B. Offer letters start from HR only (HR group or the Administrator). Automatic offers made by others wait as
--     "Ready for HR" until HR presses Send.
-- Safe to run again.

-- ===== A. Employment letters by the manager =====
alter table public.staff_letters add column if not exists verify_code text;
create unique index if not exists staff_letters_verify_code on public.staff_letters (verify_code) where verify_code is not null;

-- May I make an employment letter for this person? Never for yourself.
--   PC (level 2): frontline staff of their own house · PM (level 3): staff up to PC in their houses
--   directors (4–7): anyone below their level · HR and the Administrator: anyone.
create or replace function public.can_letter_for(p_target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_target is distinct from auth.uid() and exists (
    select 1 from profiles t
     where t.id = p_target and t.active and t.role::text <> 'family'
       and (coalesce(app_role()::text = 'admin', false)
            or coalesce(app_group(), '') = 'hr'
            or (coalesce(app_level(), 0) between 4 and 7 and coalesce(app_group(), '') = '' and coalesce(t.level, 1) < app_level())
            or (coalesce(app_level(), 0) = 3 and coalesce(app_group(), '') = '' and coalesce(t.level, 1) <= 2 and staff_in_my_houses(p_target))
            or (coalesce(app_level(), 0) = 2 and coalesce(app_group(), '') = '' and coalesce(t.level, 1) = 1
                and coalesce(t.staff_group, '') = '' and staff_in_my_houses(p_target))));
$$;
revoke all on function public.can_letter_for(uuid) from public, anon;
grant execute on function public.can_letter_for(uuid) to authenticated;

-- The people I may make letters for (for the picker).
create or replace function public.letter_targets()
returns table (id uuid, full_name text, job text, home text, hire_date date)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, sd.position, h.name, sd.hire_date
    from profiles p left join staff_details sd on sd.profile_id = p.id left join homes h on h.id = p.home_id
   where p.active and p.role::text in ('staff', 'manager') and can_letter_for(p.id)
   order by h.name nulls last, p.full_name;
$$;
revoke all on function public.letter_targets() from public, anon;
grant execute on function public.letter_targets() to authenticated;

-- Public check of a letter's verification code (no sign-in): only what the letter itself says.
create or replace function public.verify_letter(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', l.details->>'personName', 'position', l.details->>'position',
           'issued', to_char((l.sent_at at time zone 'America/Vancouver')::date, 'FMMonth FMDD, YYYY'),
           'valid', l.status = 'Issued', 'status', l.status)
    from staff_letters l
   where l.kind = 'verification' and l.verify_code = upper(btrim(p_code)) and length(btrim(p_code)) between 8 and 20
   limit 1;
$$;
revoke all on function public.verify_letter(text) from public;
grant execute on function public.verify_letter(text) to anon, authenticated;

-- ===== B. Offer letters start from HR =====
alter table public.offer_letters add column if not exists ready_for_hr_at timestamptz;

create or replace function public.is_hr_sender()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_role()::text = 'admin', false) or coalesce(app_group(), '') = 'hr';
$$;
revoke all on function public.is_hr_sender() from public, anon;
grant execute on function public.is_hr_sender() to authenticated;

-- Automatic offers: sent at once only when HR (or the Administrator, or the system) makes them. Otherwise the
-- finished draft waits for HR, and HR is told.
create or replace function public.offer_auto_send(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare o offer_letters; v uuid; who text;
begin
  select * into o from offer_letters where id = p_id;
  if o.id is null or not o.auto or o.status <> 'Draft' or o.wage is null or o.start_date is null then return false; end if;
  if not (auth.uid() is null or is_hr_sender()) then
    update offer_letters set ready_for_hr_at = coalesce(ready_for_hr_at, now()) where id = p_id;
    select full_name into who from profiles where id = o.profile_id;
    for v in select id from profiles where active and (coalesce(staff_group, '') = 'hr' or role::text = 'admin') loop
      perform notify(v, '✉️ Offer letter ready for HR to send',
        coalesce(who, 'A new staff member') || '''s offer letter (' || o.position || ') is written. Check it and press Send.',
        '/offer/' || p_id, 'offer-hr:' || p_id || ':' || v);
    end loop;
    return false;
  end if;
  update offer_letters set status = 'Sent', issued_by = o.created_by, issued_by_name = 'Human Resources Team',
         issued_by_title = 'Human Resources', issued_at = now(), ready_for_hr_at = null
   where id = p_id;
  perform notify(o.profile_id, 'Your offer letter is ready to sign',
    'Evergreen Community Care has sent you an offer of employment as ' || o.position || '. Please read and sign it.',
    '/offer/' || p_id, 'offer:' || p_id);
  return true;
end $$;
revoke all on function public.offer_auto_send(uuid) from public, anon, authenticated;

-- Sending an offer: HR or the Administrator only, signed "Human Resources Team" (no personal names).
create or replace function public.send_offer(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o offer_letters;
begin
  select * into o from offer_letters where id = p_id;
  if o.id is null then raise exception 'Offer not found.'; end if;
  if not is_hr_sender() or o.profile_id = auth.uid() then
    raise exception 'Only HR can send an offer letter (and not their own).';
  end if;
  if o.status <> 'Draft' then raise exception 'Only a draft can be sent.'; end if;
  if o.file_path is null and (o.wage is null or o.start_date is null) then
    raise exception 'Add the wage and start date (or upload your own offer letter) before sending.';
  end if;
  update offer_letters set status = 'Sent', issued_by = auth.uid(), issued_by_name = 'Human Resources Team',
         issued_by_title = 'Human Resources', issued_at = now(), ready_for_hr_at = null
   where id = p_id;
  perform notify(o.profile_id, 'Your offer letter is ready to sign',
    'Evergreen Community Care has sent you an offer of employment as ' || o.position || '. Please read and sign it.',
    '/offer/' || p_id, 'offer:' || p_id);
end $$;
revoke all on function public.send_offer(uuid) from public, anon;
grant execute on function public.send_offer(uuid) to authenticated;

-- Creating, changing or withdrawing offers directly: HR or the Administrator only (managers still read them).
alter policy offers_write on public.offer_letters
  using (profile_id <> auth.uid() and is_hr_sender())
  with check (profile_id <> auth.uid() and is_hr_sender());

-- auto_offer: report "ready_for_hr" when the offer waits for HR instead of saying it was sent.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.auto_offer(uuid)'::regprocedure);
  if position('ready_for_hr' in d) = 0 then
    d := replace(d, E'perform offer_auto_send(o.id);\n      return jsonb_build_object(''status'', ''sent'', ''id'', o.id);',
                    E'if offer_auto_send(o.id) then return jsonb_build_object(''status'', ''sent'', ''id'', o.id); end if;\n      return jsonb_build_object(''status'', ''ready_for_hr'', ''id'', o.id);');
    d := replace(d, E'perform offer_auto_send(new_id);\n    return jsonb_build_object(''status'', ''sent'', ''id'', new_id);',
                    E'if offer_auto_send(new_id) then return jsonb_build_object(''status'', ''sent'', ''id'', new_id); end if;\n    return jsonb_build_object(''status'', ''ready_for_hr'', ''id'', new_id);');
    if (length(d) - length(replace(d, 'ready_for_hr', ''))) / length('ready_for_hr') <> 2 then
      raise exception 'auto_offer did not match the expected text; not changed.';
    end if;
    execute d;
  end if;
end $$;

-- Staff requests accept the new "benefits" letter type too (government program, school or student aid).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.request_verification_letter(text, text, boolean, boolean)'::regprocedure);
  if position('''benefits''' in d) = 0 then
    execute replace(d, 'purpose in (''general'', ''bank'', ''immigration'')', 'purpose in (''general'', ''bank'', ''benefits'', ''immigration'')');
  end if;
end $$;
