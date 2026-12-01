// 🎒 School tracker helpers (supabase/school-tracker.sql).
import { todayISO, addDaysISO } from '@/lib/options';

export const STATUSES = [
  { key: 'Attended', icon: '✅', short: 'In', tone: 'ok' },
  { key: 'Late', icon: '⏰', short: 'Late', tone: 'warn' },
  { key: 'Left early', icon: '↩️', short: 'Left early', tone: 'warn' },
  { key: 'Absent – sick', icon: '🤒', short: 'Sick', tone: 'warn' },
  { key: 'Absent – excused', icon: '📝', short: 'Excused', tone: 'warn' },
  { key: 'Absent – unexcused', icon: '❌', short: 'Skipped', tone: 'bad' },
  { key: 'Suspended', icon: '⛔', short: 'Suspended', tone: 'bad' },
  { key: 'No school', icon: '🏫', short: 'No school', tone: 'none' },
];
export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s]));
export const SCHOOL_TYPES = ['School', 'Alternate program', 'Online / distributed learning', 'Day program (adult)', 'Not enrolled', 'Graduated', 'Working'];
export const ENROLLED = ['School', 'Alternate program', 'Online / distributed learning', 'Day program (adult)'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const dowOf = (iso) => DOW[new Date(`${iso}T12:00:00Z`).getUTCDay()];
export const isSchoolDay = (school, iso) => !!school && ENROLLED.includes(school.school_type) && String(school.school_days ?? 'Mon,Tue,Wed,Thu,Fri').split(',').includes(dowOf(iso));
// The BC school year starts in September.
export function schoolYearStart(today = todayISO()) {
  const [y, m] = today.split('-').map(Number);
  return `${m >= 9 ? y : y - 1}-09-01`;
}

// Attendance summary for a list of school_days rows.
export function summarize(rows) {
  const counted = (rows ?? []).filter((r) => r.status !== 'No school');
  const n = (k) => counted.filter((r) => r.status === k).length;
  const present = n('Attended') + n('Late') + n('Left early');
  return {
    days: counted.length,
    present,
    pct: counted.length ? Math.round((100 * present) / counted.length) : null,
    late: n('Late') + n('Left early'),
    sick: n('Absent – sick'),
    excused: n('Absent – excused'),
    unexcused: n('Absent – unexcused'),
    suspended: n('Suspended'),
  };
}

// The last N calendar days that are school days for this youth (newest first).
export function recentSchoolDays(school, count = 20, today = todayISO()) {
  const out = [];
  for (let i = 0; out.length < count && i < count * 3; i++) {
    const d = addDaysISO(today, -i);
    if (isSchoolDay(school, d)) out.push(d);
  }
  return out;
}
