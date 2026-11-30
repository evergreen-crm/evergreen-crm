// My Week (Roles plan, Phase B): one week, Monday to Sunday, for one person – shifts, everything due each day
// (duties and every other to-do), what was done, what is overdue, and the Impact Score. Built from the same
// records as "My to-do", so the numbers match. Also the team version for supervisors and the Monday email.
import 'server-only';
import { getMyTodos, sortTodos } from '@/lib/todos';
import { todayISO, addDaysISO } from '@/lib/options';
import { levelOf, groupOf } from '@/lib/levels';

const rows = (r) => (r && !r.error ? r.data ?? [] : []);

// Monday of the week that holds `d` (YYYY-MM-DD).
export function mondayOf(d = todayISO()) {
  const t = new Date(`${d}T12:00:00Z`);
  const wd = (t.getUTCDay() + 6) % 7; // Mon = 0
  t.setUTCDate(t.getUTCDate() - wd);
  return t.toISOString().slice(0, 10);
}
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export async function getMyWeek(supabase, profile, week = mondayOf()) {
  const today = todayISO();
  const end = addDaysISO(week, 6);
  const me = profile.id;
  const month = `${today.slice(0, 7)}-01`;
  const [todos, shifts, done, scores] = await Promise.all([
    getMyTodos(supabase, profile).then((l) => sortTodos(l, today)),
    supabase.from('shifts').select('id, shift_date, start_time, end_time, label, home_id, homes(name)').eq('profile_id', me).gte('shift_date', week).lte('shift_date', end).order('start_time'),
    supabase.from('action_items').select('id, title, closed_at, due_date, duty_id').eq('owner_id', me).not('closed_at', 'is', null).gte('closed_at', `${week}T00:00:00`).lte('closed_at', `${end}T23:59:59`),
    supabase.from('impact_scores').select('month, score, card, items, available').eq('profile_id', me).lte('month', month).order('month', { ascending: false }).limit(2),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(week, i);
    return { date, name: DAY_NAMES[i], isToday: date === today, shifts: [], due: [], done: [] };
  });
  const byDate = Object.fromEntries(days.map((d) => [d.date, d]));
  for (const s of rows(shifts)) byDate[s.shift_date]?.shifts.push(s);
  for (const a of rows(done)) byDate[String(a.closed_at).slice(0, 10)]?.done.push(a);
  const overdue = [], anytime = [], later = [], startHere = [];
  for (const t of todos) {
    // A new hire's offer letter comes first, whatever its date (dry run, Nov 29 2026).
    if (String(t.key).startsWith('offer:')) { startHere.push(t); continue; }
    if (t.due && t.due < today && t.due < week) overdue.push(t);
    else if (t.due && byDate[t.due]) byDate[t.due].due.push(t);
    else if (t.due && t.due < today) overdue.push(t);
    else if (!t.due) anytime.push(t);
    else if (t.due > end) later.push(t);
  }
  const [now, before] = rows(scores);
  const dueCount = days.reduce((n, d) => n + d.due.length, 0);
  const doneCount = days.reduce((n, d) => n + d.done.length, 0);
  const shiftCount = days.reduce((n, d) => n + d.shifts.length, 0);
  return { week, end, today, days, overdue, anytime, startHere, later: later.slice(0, 8), dueCount, doneCount, shiftCount, score: now ?? null, scoreBefore: before ?? null };
}

// My team's week: everyone this person supervises, one line each. Row-level security decides who they can see;
// Program Coordinators see their house, Program Managers and above see the people below them, HR sees everyone.
export async function getTeamWeek(supabase, profile, week = mondayOf()) {
  const lvl = levelOf(profile);
  const hr = groupOf(profile) === 'hr' || profile.role === 'admin';
  if (lvl < 2 && !hr) return null;
  const today = todayISO();
  const end = addDaysISO(week, 6);
  const month = `${today.slice(0, 7)}-01`;
  const [{ data: people }, { data: homes }, { data: managed }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, level, role, staff_group, home_id').in('role', ['staff', 'manager', 'admin']).eq('active', true).neq('id', profile.id).order('full_name'),
    supabase.from('homes').select('id, name'),
    supabase.from('manager_homes').select('home_id').eq('profile_id', profile.id),
  ]);
  const myHomes = new Set([profile.home_id, ...(managed ?? []).map((m) => m.home_id)].filter(Boolean));
  const team = (people ?? []).filter((p) => {
    const pl = p.role === 'admin' ? 8 : p.level ?? 1;
    if (hr || profile.role === 'admin') return true;
    if (lvl >= 3) return pl < lvl;
    return pl < lvl && p.home_id && myHomes.has(p.home_id); // Program Coordinator: their house
  });
  const ids = team.map((p) => p.id);
  if (!ids.length) return { week, end, team: [], homes: homes ?? [] };
  const [items, shifts, scores] = await Promise.all([
    supabase.from('action_items').select('owner_id, due_date, closed_at, status').in('owner_id', ids).or(`closed_at.is.null,closed_at.gte.${week}T00:00:00`).lte('due_date', end),
    supabase.from('shifts').select('profile_id, shift_date').in('profile_id', ids).gte('shift_date', week).lte('shift_date', end),
    supabase.from('impact_scores').select('profile_id, month, score, card, items').in('profile_id', ids).gte('month', addDaysISO(month, -40).slice(0, 8) + '01'),
  ]);
  const homeName = Object.fromEntries((homes ?? []).map((h) => [h.id, h.name]));
  const out = team.map((p) => {
    const mine = rows(items).filter((i) => i.owner_id === p.id);
    const open = mine.filter((i) => !i.closed_at);
    const sc = rows(scores).filter((s) => s.profile_id === p.id).sort((a, b) => b.month.localeCompare(a.month));
    return {
      ...p, home: homeName[p.home_id] ?? null,
      overdue: open.filter((i) => i.due_date && i.due_date < today).length,
      dueThisWeek: open.filter((i) => i.due_date && i.due_date >= today && i.due_date <= end).length,
      doneThisWeek: mine.filter((i) => i.closed_at && String(i.closed_at).slice(0, 10) >= week).length,
      shifts: rows(shifts).filter((s) => s.profile_id === p.id).length,
      score: sc[0] ?? null, scoreBefore: sc[1] ?? null,
    };
  }).sort((a, b) => b.overdue - a.overdue || a.full_name.localeCompare(b.full_name));
  return { week, end, team: out };
}

// Monday email (B2): a short plan for the week, built with the admin client in the nightly job.
export async function weekDigest(admin, person, week = mondayOf()) {
  const today = todayISO();
  const end = addDaysISO(week, 6);
  const month = `${today.slice(0, 7)}-01`;
  const [items, shifts, score] = await Promise.all([
    admin.from('action_items').select('id, title, due_date').eq('owner_id', person.id).is('closed_at', null).lte('due_date', end).order('due_date'),
    admin.from('shifts').select('shift_date, start_time, end_time, label, homes(name)').eq('profile_id', person.id).gte('shift_date', week).lte('shift_date', end).order('shift_date'),
    admin.from('impact_scores').select('score, items, card').eq('profile_id', person.id).eq('month', month).maybeSingle(),
  ]);
  const open = rows(items);
  return {
    overdue: open.filter((i) => i.due_date < today),
    due: open.filter((i) => i.due_date >= today),
    shifts: rows(shifts),
    score: score?.data ?? null,
  };
}
