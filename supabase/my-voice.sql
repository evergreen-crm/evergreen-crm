-- 🗣️ My Voice (Nov 30, 2026): youth (MCFD) and adults (CLBC) share how they are, say something,
-- or press "I don't feel safe". They open their own page with a personal link (QR code) and a 4-digit PIN they
-- choose. No staff account is used. Safe to run again.

-- 1. Their link and PIN. Only the server reads or writes this table (no access for signed-in users).
create table if not exists public.voice_access (
  resident_id uuid primary key references public.residents(id) on delete cascade,
  token text not null unique,
  pin_hash text,
  pin_set_at timestamptz,
  fails int not null default 0,
  locked_until timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.voice_access enable row level security;
revoke all on public.voice_access from anon, authenticated;

-- 2. "How am I today?" – one face per day (the latest tap counts).
create table if not exists public.voice_moods (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete cascade,
  home_id uuid references public.homes(id),
  day date not null default (now() at time zone 'America/Vancouver')::date,
  mood text not null check (mood in ('great', 'okay', 'not_good')),
  created_at timestamptz not null default now(),
  unique (resident_id, day)
);
alter table public.voice_moods enable row level security;

-- 3. Messages. send_to 'pc' = their Program Coordinator; 'outside' = Program Manager and directors only
-- (house staff can't see it). 'unsafe' always goes outside.
create table if not exists public.voice_messages (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('MV-' || upper(substr(md5(random()::text), 1, 6))),
  resident_id uuid not null references public.residents(id) on delete cascade,
  home_id uuid references public.homes(id),
  kind text not null check (kind in ('idea', 'worry', 'complaint', 'thanks', 'unsafe', 'plan')),
  send_to text not null default 'pc' check (send_to in ('pc', 'outside')),
  body text,
  audio_path text,
  status text not null default 'Open' check (status in ('Open', 'Replied', 'Closed')),
  due_at timestamptz not null,
  complaint_id uuid references public.complaints(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists voice_messages_home on public.voice_messages (home_id, status);
alter table public.voice_messages enable row level security;

create table if not exists public.voice_replies (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.voice_messages(id) on delete cascade,
  body text not null,
  by_profile_id uuid references public.profiles(id),
  by_title text,
  created_at timestamptz not null default now()
);
alter table public.voice_replies enable row level security;

-- Who may read a message: PC messages – the house's PC, PM and directors (like social-worker access);
-- outside and "unsafe" messages – the house's PM, directors (level 4+) and the Administrator only.
create or replace function public.voice_can_read(p_send_to text, p_home uuid, p_resident uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_role() = 'admin', false)
      or (coalesce(app_level(), 0) >= 4 and app_group() is null)
      or (coalesce(app_level(), 0) = 3 and app_group() is null and coalesce(app_scope_home('ind', p_home), false))
      or (p_send_to = 'pc' and coalesce(can_manage_workers(p_resident), false));
$$;
revoke all on function public.voice_can_read(text, uuid, uuid) from public, anon;
grant execute on function public.voice_can_read(text, uuid, uuid) to authenticated;

drop policy if exists voice_messages_read on public.voice_messages;
create policy voice_messages_read on public.voice_messages for select to authenticated
  using (voice_can_read(send_to, home_id, resident_id));
drop policy if exists voice_replies_read on public.voice_replies;
create policy voice_replies_read on public.voice_replies for select to authenticated
  using (exists (select 1 from voice_messages m where m.id = message_id and voice_can_read(m.send_to, m.home_id, m.resident_id)));
drop policy if exists voice_moods_read on public.voice_moods;
create policy voice_moods_read on public.voice_moods for select to authenticated
  using (coalesce(can_manage_workers(resident_id), false) or coalesce(app_level(), 0) >= 4 or app_role() = 'admin');
revoke all on public.voice_messages, public.voice_replies, public.voice_moods from anon;
revoke insert, update, delete on public.voice_messages, public.voice_replies, public.voice_moods from authenticated;
grant select on public.voice_messages, public.voice_replies, public.voice_moods to authenticated;

-- Who gets told: 'pc' → the house's PC (or PM if none); 'outside' → the house's PM and the lowest director level.
create or replace function public.voice_people(h uuid, who text)
returns setof uuid language sql stable security definer set search_path = public as $$
  select x from house_alert_people(h, 'pc') x where who = 'pc'
  union
  select p.id from profiles p where who = 'outside' and p.active and coalesce(p.level, 1) = 3 and p.staff_group is null
     and (p.home_id = h or exists (select 1 from manager_homes m where m.profile_id = p.id and m.home_id = h))
  union
  select p.id from profiles p where who = 'outside' and p.active and p.staff_group is null and coalesce(p.level, 1) = (
     select min(coalesce(q.level, 1)) from profiles q where q.active and q.staff_group is null and coalesce(q.level, 1) between 4 and 7);
$$;
revoke all on function public.voice_people(uuid, text) from public, anon, authenticated;

-- A new message tells the right people (an "unsafe" one is marked urgent, so it is emailed at once).
create or replace function public.voice_message_alert() returns trigger language plpgsql security definer set search_path = public as $$
declare v uuid; t text;
begin
  t := case new.kind when 'unsafe' then '🆘 A resident pressed “I don’t feel safe”'
                     when 'complaint' then '🗣️ New complaint through My Voice'
                     when 'worry' then '🗣️ A resident shared a worry'
                     when 'plan' then '🗣️ A resident wrote what they want in their plan'
                     when 'idea' then '🗣️ A resident shared an idea'
                     else '🗣️ A resident sent a thank-you' end;
  for v in select * from voice_people(new.home_id, new.send_to) loop
    insert into notifications (profile_id, title, body, link, dedupe_key, urgent)
    values (v, t, 'Ref. ' || new.ref || ' – please read and reply'
               || case when new.kind = 'unsafe' then ' now. Check on the resident’s safety first.' else '.' end,
            '/voice?m=' || new.id, 'voice:' || new.id || ':' || v, new.kind = 'unsafe')
    on conflict (dedupe_key) do nothing;
  end loop;
  return new;
end $$;
revoke all on function public.voice_message_alert() from public, anon, authenticated;
drop trigger if exists voice_message_alert on public.voice_messages;
create trigger voice_message_alert after insert on public.voice_messages for each row execute function public.voice_message_alert();

-- Three "not good" days in a row → the PC is told (once per run of days).
create or replace function public.voice_mood_alert() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; v uuid;
begin
  if new.mood <> 'not_good' then return new; end if;
  select count(*) into n from voice_moods m
   where m.resident_id = new.resident_id and m.mood = 'not_good' and m.day between new.day - 2 and new.day;
  if n >= 3 then
    for v in select * from voice_people(new.home_id, 'pc') loop
      perform notify(v, '🗣️ A resident has felt “not good” 3 days in a row', 'Please check in with them.',
                     '/voice?r=' || new.resident_id, 'voice-mood:' || new.resident_id || ':' || new.day || ':' || v);
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.voice_mood_alert() from public, anon, authenticated;
drop trigger if exists voice_mood_alert on public.voice_moods;
create trigger voice_mood_alert after insert or update on public.voice_moods for each row execute function public.voice_mood_alert();

-- Staff reply (or close). The youth sees the reply on their page. Nobody can edit or delete what they sent.
create or replace function public.voice_reply(p_message uuid, p_body text, p_close boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare m voice_messages; who text;
begin
  select * into m from voice_messages where id = p_message;
  if m.id is null or not voice_can_read(m.send_to, m.home_id, m.resident_id) then raise exception 'You can’t reply to this message.'; end if;
  if coalesce(trim(p_body), '') = '' and not p_close then raise exception 'Write a reply.'; end if;
  if coalesce(trim(p_body), '') <> '' then
    select case when p.role = 'admin' then 'Evergreen leadership'
                when coalesce(p.level, 1) = 2 then 'Your Program Coordinator'
                when coalesce(p.level, 1) = 3 then 'Your Program Manager'
                else 'Evergreen leadership' end into who from profiles p where p.id = auth.uid();
    insert into voice_replies (message_id, body, by_profile_id, by_title) values (p_message, left(trim(p_body), 3000), auth.uid(), coalesce(who, 'Evergreen'));
  end if;
  update voice_messages set status = case when p_close then 'Closed' else 'Replied' end where id = p_message;
end $$;
revoke all on function public.voice_reply(uuid, text, boolean) from public, anon;
grant execute on function public.voice_reply(uuid, text, boolean) to authenticated;

-- No reply in time (24 hours for "unsafe", 3 days for the rest) → the house's PM and a director are told.
create or replace function public.voice_overdue_scan() returns int language plpgsql security definer set search_path = public as $$
declare m record; v uuid; n int := 0;
begin
  for m in select * from voice_messages where status = 'Open' and due_at < now() loop
    for v in select * from voice_people(m.home_id, 'outside') loop
      insert into notifications (profile_id, title, body, link, dedupe_key, urgent)
      values (v, '⏰ My Voice message not answered in time', 'Ref. ' || m.ref || ' is still waiting for a reply.', '/voice?m=' || m.id,
              'voice-late:' || m.id || ':' || v, m.kind = 'unsafe')
      on conflict (dedupe_key) do nothing;
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.voice_overdue_scan() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('voice-late') where exists (select 1 from cron.job where jobname = 'voice-late');
  perform cron.schedule('voice-late', '15 * * * *', 'select public.voice_overdue_scan()');
end $$;

-- 4. Voice notes (private).
insert into storage.buckets (id, name, public, file_size_limit) values ('voice-notes', 'voice-notes', false, 5242880)
on conflict (id) do nothing;
