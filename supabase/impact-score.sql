-- Performance and Impact Score (policy ECC-HR-PERF-2026-001, approved Nov 29 2026).
-- impact_scores: one row per staff member per month, worked out by the nightly job (lib/impactScore.js).
-- impact_ratings: the supervisor's 1-5 rating for the rated parts of a month.
-- action_items.excused_*: a supervisor marks a missed item "not their fault"; it is left out of the score.
-- Visible-only until May 29 2027: nothing here changes pay, badges or promotion. Safe to run more than once.

create table if not exists impact_scores (
  profile_id  uuid not null references profiles(id) on delete cascade,
  month       date not null check (extract(day from month) = 1),
  card        text not null,
  parts       jsonb not null default '[]',
  lost        jsonb not null default '[]',
  earned      numeric not null default 0,
  available   numeric not null default 0,
  score       numeric,
  computed_at timestamptz not null default now(),
  primary key (profile_id, month)
);
create index if not exists impact_scores_month on impact_scores (month);

create table if not exists impact_ratings (
  profile_id uuid not null references profiles(id) on delete cascade,
  month      date not null check (extract(day from month) = 1),
  part_key   text not null,
  rating     int not null check (rating between 1 and 5),
  note       text check (length(note) <= 1000),
  rated_by   uuid references profiles(id),
  rated_at   timestamptz not null default now(),
  primary key (profile_id, month, part_key),
  check (rating > 2 or length(coalesce(note, '')) > 0)   -- a 1 or 2 needs a written reason (policy 3.3)
);

alter table action_items add column if not exists excused_reason text;
alter table action_items add column if not exists excused_by uuid references profiles(id);
alter table action_items add column if not exists excused_at timestamptz;

-- Who rates and excuses: the people who set badges (Program Manager+ for lower levels, HR for frontline/PC),
-- plus a Program Coordinator for lower-level staff in a house they cover. Nobody rates themselves.
create or replace function can_rate_impact(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(target <> auth.uid() and (
       coalesce(can_set_badge(target), false)
    or (coalesce(app_level(), 0) >= 2 and badge_target_level(target) < coalesce(app_level(), 0)
        and exists (select 1 from profiles t where t.id = target and t.home_id is not null and coalesce(app_sees_home(t.home_id), false)))), false);
$$;
grant execute on function can_rate_impact(uuid) to authenticated;

alter table impact_scores enable row level security;
alter table impact_ratings enable row level security;
drop policy if exists impact_scores_read on impact_scores;
drop policy if exists impact_ratings_read on impact_ratings;
drop policy if exists impact_ratings_write on impact_ratings;
drop policy if exists impact_ratings_change on impact_ratings;
create policy impact_scores_read on impact_scores for select using (can_see_badge(profile_id) or can_rate_impact(profile_id));
create policy impact_ratings_read on impact_ratings for select using (can_see_badge(profile_id) or can_rate_impact(profile_id));
create policy impact_ratings_write on impact_ratings for insert with check (can_rate_impact(profile_id) and rated_by = auth.uid());
create policy impact_ratings_change on impact_ratings for update using (can_rate_impact(profile_id)) with check (can_rate_impact(profile_id) and rated_by = auth.uid());

-- Excuse (or un-excuse) a missed item for someone you rate. Written to the audit trail by the action_items trigger, if any.
create or replace function excuse_action_item(item uuid, reason text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select owner_id into o from action_items where id = item;
  if o is null or not coalesce(can_rate_impact(o), false) then raise exception 'You cannot excuse this item.'; end if;
  if reason is null or length(trim(reason)) < 5 then
    update action_items set excused_reason = null, excused_by = null, excused_at = null where id = item;
  else
    update action_items set excused_reason = left(trim(reason), 500), excused_by = auth.uid(), excused_at = now() where id = item;
  end if;
end $$;
revoke execute on function excuse_action_item(uuid, text) from public, anon;
grant execute on function excuse_action_item(uuid, text) to authenticated;

select 'impact score ready' as result;
