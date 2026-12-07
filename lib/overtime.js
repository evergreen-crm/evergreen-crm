// Overtime per time entry, the B.C. way: past 8 hours in a day, or past 40 regular hours in a Sunday–Saturday
// week. Used before approval so shifts with overtime go to the Program Manager's "Overtime check".
import { TZ } from '@/lib/options';

const localDate = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(ts));
const dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const weekStart = (d) => addDays(d, -dow(d));          // Sunday
export const entryHours = (e) => (!e.clock_out ? 0 : Math.max(0, (new Date(e.clock_out) - new Date(e.clock_in)) / 3600000 - (e.break_minutes ?? 0) / 60));
const r2 = (n) => Math.round(n * 100) / 100;

// entries: one person's finished entries (any approval state). Returns Map(entry id -> overtime hours).
// Hours are counted in clock-in order, so the shift that crosses 8 h / 40 h carries the overtime.
export function overtimeByEntry(entries) {
  const out = new Map();
  const list = [...entries].filter((e) => e.clock_out).sort((a, b) => String(a.clock_in).localeCompare(String(b.clock_in)));
  const day = new Map(); const week = new Map();
  for (const e of list) {
    const d = localDate(e.clock_in); const w = weekStart(d); const h = entryHours(e);
    const before = day.get(d) ?? 0;
    const dailyOt = Math.max(0, before + h - 8) - Math.max(0, before - 8);
    day.set(d, before + h);
    const reg = h - dailyOt;
    const wb = week.get(w) ?? 0;
    const weeklyOt = Math.max(0, wb + reg - 40) - Math.max(0, wb - 40);
    week.set(w, wb + reg);
    out.set(e.id, r2(dailyOt + weeklyOt));
  }
  return out;
}

// Group entries by person and work out overtime for each entry.
export function overtimeMap(entries) {
  const by = new Map();
  for (const e of entries) by.set(e.profile_id, [...(by.get(e.profile_id) ?? []), e]);
  const all = new Map();
  for (const list of by.values()) for (const [k, v] of overtimeByEntry(list)) all.set(k, v);
  return all;
}

export const OT_REASONS = [
  'No relief staff available without overtime',
  'No coordinator or manager could swap (already at 2 swaps or no office day left)',
  'Emergency or resident safety',
  'Staff held over (late handover or incident)',
  'Other (explain in the note)',
];
export { localDate as otLocalDate };
