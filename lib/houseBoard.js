// Live house board (Roles plan Phase D): what is happening in each house today – who is on shift and clocked in,
// shift checklist progress, daily notes written, medication doses given / late / coming up, open incidents and
// overdue duties – with a green / amber / red light. Row-level security decides which houses a person sees.
import 'server-only';
import { todayISO, nowTime } from '@/lib/options';

const rows = (r) => (r && !r.error ? r.data ?? [] : []);
const mins = (t) => { const [h, m] = String(t).slice(0, 5).split(':').map(Number); return h * 60 + m; };

export async function houseBoards(supabase, homeIds = null) {
  const today = todayISO();
  const now = mins(nowTime());
  const homesQ = supabase.from('homes').select('id, name, program').order('name');
  const { data: homes } = homeIds ? await homesQ.in('id', homeIds) : await homesQ;
  const ids = (homes ?? []).map((h) => h.id);
  if (!ids.length) return { today, now, boards: [] };
  const [shifts, clocked, lists, residents, notes, incidents, items] = await Promise.all([
    supabase.from('shifts').select('id, home_id, start_time, end_time, label, profile_id, person:profile_id(full_name)').in('home_id', ids).eq('shift_date', today).order('start_time'),
    supabase.from('time_entries').select('profile_id, home_id, clock_in, person:profile_id(full_name)').in('home_id', ids).is('clock_out', null).gte('clock_in', `${today}T00:00:00-07:00`),
    supabase.from('shift_checklists').select('id, home_id, shift, status, ends_at, person:profile_id(full_name), shift_checklist_ticks(status)').in('home_id', ids).eq('shift_date', today),
    supabase.from('residents').select('id, home_id, first_name, last_name').in('home_id', ids).is('discharge_date', null),
    supabase.from('shift_notes').select('resident_id, signed_at').eq('note_date', today),
    supabase.from('incidents').select('id, home_id, resident_id, incident_type, is_critical, occurred_on, verbal_report_at, written_report_sent_on, created_at').in('home_id', ids).eq('status', 'Open'),
    supabase.from('action_items').select('id, home_id, title, due_date, severity').in('home_id', ids).not('status', 'in', '("Closed","Dismissed")').lt('due_date', today),
  ]);
  const resIds = rows(residents).map((r) => r.id);
  const [meds, given] = resIds.length ? await Promise.all([
    supabase.from('medications').select('id, resident_id, name, times, start_date, end_date, active').in('resident_id', resIds).eq('active', true),
    supabase.from('med_administrations').select('medication_id, scheduled_time').eq('admin_date', today).in('resident_id', resIds),
  ]) : [{ data: [] }, { data: [] }];
  const signed = new Set(rows(given).filter((g) => g.scheduled_time).map((g) => `${g.medication_id}:${String(g.scheduled_time).slice(0, 5)}`));
  const resById = Object.fromEntries(rows(residents).map((r) => [r.id, r]));
  const noted = new Set(rows(notes).map((n) => n.resident_id));
  const name = (r) => (r ? `${r.first_name ?? ''} ${(r.last_name ?? '').slice(0, 1)}.`.trim() : 'Resident');

  const boards = (homes ?? []).map((h) => {
    const sh = rows(shifts).filter((s) => s.home_id === h.id);
    const onNow = sh.filter((s) => mins(s.start_time) <= now && (mins(s.end_time) > now || mins(s.end_time) <= mins(s.start_time)));
    const openShiftsNow = onNow.filter((s) => !s.profile_id);
    const clockedIn = rows(clocked).filter((c) => c.home_id === h.id);
    const cl = rows(lists).filter((c) => c.home_id === h.id).map((c) => {
      const ticks = c.shift_checklist_ticks ?? [];
      return { ...c, done: ticks.filter((t) => t.status === 'Done').length, problems: ticks.filter((t) => t.status === 'Problem').length, total: ticks.length,
        late: c.status !== 'Signed' && c.ends_at && new Date(c.ends_at) < new Date() };
    });
    const res = rows(residents).filter((r) => r.home_id === h.id);
    const noNote = res.filter((r) => !noted.has(r.id));
    // Medication doses today: given, late (over an hour past the time, not signed), coming up.
    const doses = { given: 0, late: [], upcoming: 0 };
    for (const m of rows(meds).filter((x) => resById[x.resident_id]?.home_id === h.id)) {
      if ((m.start_date && m.start_date > today) || (m.end_date && m.end_date < today)) continue;
      for (const t of m.times ?? []) {
        const tt = String(t).slice(0, 5);
        if (signed.has(`${m.id}:${tt}`)) doses.given++;
        else if (now - mins(tt) > 60) doses.late.push({ resident: name(resById[m.resident_id]), med: m.name, time: tt, rid: m.resident_id });
        else doses.upcoming++;
      }
    }
    const inc = rows(incidents).filter((i) => i.home_id === h.id);
    const unreported = inc.filter((i) => i.is_critical && !i.verbal_report_at);
    const overdue = rows(items).filter((i) => i.home_id === h.id);
    // Light: red = a late dose, a critical incident not yet phoned in, or a shift on now with nobody in it;
    // amber = a checklist past its end not signed, overdue duties, or no daily note after 6 pm; green otherwise.
    const reasons = [];
    if (doses.late.length) reasons.push({ level: 'red', text: `${doses.late.length} medication dose(s) more than an hour late` });
    if (unreported.length) reasons.push({ level: 'red', text: `${unreported.length} critical incident(s) not yet reported to the funder by phone` });
    if (openShiftsNow.length) reasons.push({ level: 'red', text: `${openShiftsNow.length} shift(s) on now with nobody assigned` });
    if (cl.some((c) => c.late)) reasons.push({ level: 'amber', text: 'A shift checklist is past its end time and not signed' });
    if (overdue.length) reasons.push({ level: 'amber', text: `${overdue.length} overdue duty / action item(s)` });
    if (now >= 18 * 60 && noNote.length) reasons.push({ level: 'amber', text: `${noNote.length} resident(s) with no daily note yet today` });
    const light = reasons.some((r) => r.level === 'red') ? 'red' : reasons.length ? 'amber' : 'green';
    return { home: h, light, reasons, shifts: sh, onNow, clockedIn, checklists: cl, residents: res, noNote, doses, incidents: inc, unreported, overdue };
  });
  return { today, now, boards };
}

export const LIGHT = { red: { icon: '🔴', label: 'Needs action now' }, amber: { icon: '🟠', label: 'Needs attention' }, green: { icon: '🟢', label: 'On track' } };
