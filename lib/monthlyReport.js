// Monthly progress report (supabase/monthly-reports.sql): works out the month's numbers for one person from the
// records the signed-in user can see. The coordinator's words and the sign-off live in monthly_reports.
import { todayISO, addDaysISO } from '@/lib/options';
import { STATUSES as SCHOOL } from '@/lib/school';

export const monthStart = (m) => `${m}-01`;
export function monthEnd(m) { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); }
export function prevMonth(today = todayISO()) { const [y, mo] = today.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 2, 1)); return d.toISOString().slice(0, 7); }
export function shiftMonth(m, n) { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); }
export const monthLabel = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const readMonth = (v, today = todayISO()) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? '') && v <= today.slice(0, 7) ? v : prevMonth(today));
export const dueOn = (m) => `${shiftMonth(m, 1)}-10`;
const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5) + 1;
const tally = (arr) => arr.reduce((m, k) => { if (k) m[k] = (m[k] ?? 0) + 1; return m; }, {});

// Is this person in care for any of the month?
export const inCareIn = (r, m) => (!r.admission_date || r.admission_date <= monthEnd(m)) && (!r.discharge_date || r.discharge_date >= monthStart(m));

export async function loadMonthly(supabase, resident, m) {
  const s = monthStart(m), e = monthEnd(m), id = resident.id;
  const [plan, goals, steps, notes, meds, appts, school, inc, miss, away, moods, report] = await Promise.all([
    supabase.from('care_plans').select('next_review_on, iep_due_on, medical_due_on, dental_due_on, eye_due_on, rights_review_due_on').eq('resident_id', id).maybeSingle(),
    supabase.from('goals').select('id, title, domain, status, target_date, reviewed_on, review_note').eq('resident_id', id).order('created_at'),
    supabase.from('goal_steps').select('goal_id, step, done_on, goals!inner(resident_id)').eq('goals.resident_id', id).gte('done_on', s).lte('done_on', e),
    supabase.from('shift_notes').select('note_date, mood, meals, activities, goal_ids').eq('resident_id', id).gte('note_date', s).lte('note_date', e),
    supabase.from('med_administrations').select('status').eq('resident_id', id).gte('admin_date', s).lte('admin_date', e),
    supabase.from('appointments').select('title, category, appt_date, status').eq('resident_id', id).gte('appt_date', s).lte('appt_date', e).order('appt_date'),
    supabase.from('school_days').select('day, status').eq('resident_id', id).gte('day', s).lte('day', e),
    supabase.from('incidents').select('occurred_on, incident_type, is_critical, physical_intervention, police_involved').eq('resident_id', id).gte('occurred_on', s).lte('occurred_on', e).order('occurred_on'),
    supabase.from('missing_episodes').select('started_at, found_at, status').eq('resident_id', id).gte('started_at', s + 'T00:00:00-08:00').lte('started_at', e + 'T23:59:59-08:00'),
    supabase.from('resident_away').select('away_from, back_on, reason').eq('resident_id', id).is('cancelled_at', null).lte('away_from', e).or(`back_on.is.null,back_on.gte.${s}`),
    supabase.from('voice_moods').select('mood').eq('resident_id', id).gte('day', s).lte('day', e),
    supabase.from('monthly_reports').select('*, signer:signed_by(full_name), sender:sent_by(full_name), editor:updated_by(full_name)').eq('resident_id', id).eq('month', s).maybeSingle(),
  ]);

  // Days in care this month, and nights away (away days inside the stay).
  const today = todayISO();
  const from = [s, resident.admission_date].filter(Boolean).sort().pop();
  const to = [e, resident.discharge_date, today].filter(Boolean).sort()[0];
  const inCare = from <= to ? days(from, to) : 0;
  let awayDays = 0;
  for (const a of away.data ?? []) {
    const af = [a.away_from, from].sort().pop(); const at = [a.back_on ? addDaysISO(a.back_on, -1) : to, to].sort()[0];
    if (af <= at) awayDays += days(af, at);
  }

  const noteRows = notes.data ?? [];
  const goalNotes = tally(noteRows.flatMap((n) => n.goal_ids ?? []));
  const goalList = (goals.data ?? []).filter((g) => g.status === 'Active' || (g.reviewed_on && g.reviewed_on >= s && g.reviewed_on <= e)).map((g) => ({
    ...g, notes: goalNotes[g.id] ?? 0, steps: (steps.data ?? []).filter((x) => x.goal_id === g.id).map((x) => x.step),
  }));
  const medT = tally((meds.data ?? []).map((x) => x.status));
  const medDue = Object.values(medT).reduce((a, b) => a + b, 0) - (medT.Held ?? 0);
  const schoolT = tally((school.data ?? []).map((x) => x.status));
  const schoolDays = (school.data ?? []).filter((x) => x.status !== 'No school').length;
  const attended = (schoolT.Attended ?? 0) + (schoolT.Late ?? 0) + (schoolT['Left early'] ?? 0);
  const incRows = inc.data ?? [];
  const missRows = miss.data ?? [];
  const missHours = missRows.reduce((a, x) => a + (x.found_at ? (Date.parse(x.found_at) - Date.parse(x.started_at)) / 36e5 : 0), 0);

  return {
    month: m, start: s, end: e, inCare, awayDays, away: away.data ?? [],
    plan: plan.data, goals: goalList,
    notes: { count: noteRows.length, daysWithNote: new Set(noteRows.map((n) => n.note_date)).size, moods: tally(noteRows.map((n) => n.mood)),
      meals: tally(noteRows.map((n) => n.meals)), activities: tally(noteRows.flatMap((n) => String(n.activities ?? '').split(/\s*,\s*/).filter(Boolean))) },
    voiceMoods: tally((moods.data ?? []).map((x) => x.mood)),
    meds: { tally: medT, due: medDue, given: medT.Given ?? 0, pct: medDue ? Math.round(((medT.Given ?? 0) / medDue) * 100) : null },
    appts: appts.data ?? [],
    school: { tally: schoolT, days: schoolDays, attended, pct: schoolDays ? Math.round((attended / schoolDays) * 100) : null, order: SCHOOL.map((x) => x.key) },
    incidents: { rows: incRows, total: incRows.length, critical: incRows.filter((i) => i.is_critical).length, physical: incRows.filter((i) => i.physical_intervention).length,
      police: incRows.filter((i) => i.police_involved).length, byType: tally(incRows.map((i) => i.incident_type)) },
    missing: { count: missRows.length, hours: Math.round(missHours * 10) / 10 },
    report: report.data ?? null,
  };
}
