// 🗓 My duty calendar (Dec 4, 2026): every duty in the duty register for a role, grouped by how often, with the
// next due date, where to do it and what proof to keep. Due dates follow the duty engine exactly
// (duty_run_schedules): weekly = Friday, monthly = day N (or the last day), quarterly = days after quarter end,
// yearly = a fixed date, November 11 (policy review), or each admission / hire anniversary.
// The engine puts each duty in My to-do and My Week ahead of time: 4 days (weekly), 7 (monthly), 14 (quarterly), 30 (yearly).
import { addDaysISO } from '@/lib/options';

export const DUTY_ROLES = [
  { key: 'support_worker', label: 'Child and Youth Worker / Support Worker' },
  { key: 'home_lead', label: 'Team Leader' },
  { key: 'program_coordinator', label: 'Program Coordinator' },
  { key: 'program_manager', label: 'Program Manager' },
  { key: 'hr', label: 'Human Resources' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'clinical_lead', label: 'Clinical Lead' },
  { key: 'director_of_operations', label: 'Director of Operations' },
  { key: 'executive_director', label: 'Executive Director' },
  { key: 'cso', label: 'Chief Strategic Officer' },
  { key: 'ceo', label: 'CEO' },
  { key: 'board', label: 'Board of Directors' },
];

// The duty role a person starts on (they can look at any other role too).
export function dutyRoleOf(profile, lvl, grp) {
  if (grp === 'hr') return 'hr';
  if (grp === 'payroll') return 'payroll';
  if (profile?.role === 'admin' || lvl >= 7) return 'ceo';
  return { 1: 'support_worker', 2: 'program_coordinator', 3: 'program_manager', 4: 'director_of_operations', 5: 'executive_director', 6: 'cso' }[lvl] ?? 'support_worker';
}

export const BUCKETS = [
  { key: 'shift', label: 'Every shift', icon: '🔁', note: 'On your shift checklist.' },
  { key: 'weekly', label: 'Every week', icon: '📅', note: 'Due Friday. In your to-do from Monday.' },
  { key: 'monthly', label: 'Every month', icon: '🗓', note: 'In your to-do a week before.' },
  { key: 'quarterly', label: 'Every 3 months', icon: '📊', note: 'Quarters end Mar 31, Jun 30, Sep 30, Dec 31. In your to-do two weeks before.' },
  { key: 'semiannual', label: 'Every 6 months', icon: '🕕', note: 'In your to-do a month before.' },
  { key: 'annual', label: 'Every year', icon: '📆', note: 'In your to-do a month before.' },
  { key: 'event', label: 'When something happens', icon: '⚡', note: 'A task is made for you when it happens (an admission, an incident, a new hire…).' },
];

export function bucketOf(d) {
  if (d.trigger_kind === 'checklist') return 'shift';
  if (d.trigger_kind === 'schedule') return d.schedule;
  return 'event';
}

const iso = (y, m, day) => `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// Next due date on or after `today` (YYYY-MM-DD), or null with a plain-words "when".
export function nextDue(d, today) {
  const [y, m] = today.split('-').map(Number);
  if (d.trigger_kind !== 'schedule') return null;
  if (d.schedule === 'weekly') {
    const t = new Date(`${today}T12:00:00Z`);
    const add = (5 - t.getUTCDay() + 7) % 7; // Friday
    return addDaysISO(today, add);
  }
  if (d.schedule === 'monthly') {
    const pick = (yy, mm) => (d.schedule_param === 'last' ? iso(yy, mm, lastDay(yy, mm)) : iso(yy, mm, Math.min(Number(d.schedule_param) || 1, 28)));
    const thisM = pick(y, m);
    return thisM >= today ? thisM : pick(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1);
  }
  if (d.schedule === 'quarterly') {
    const plus = Number(d.schedule_param) || 0;
    for (let i = 0; i < 6; i++) {
      const qm = Math.ceil(m / 3) * 3 + i * 3; // quarter-end month, rolling forward
      const yy = y + Math.floor((qm - 1) / 12), mm = ((qm - 1) % 12) + 1;
      const due = addDaysISO(iso(yy, mm, lastDay(yy, mm)), plus);
      if (due >= today) return due;
    }
  }
  if (d.schedule === 'annual' && /^\d{2}-\d{2}$/.test(d.schedule_param ?? '')) {
    const thisY = `${y}-${d.schedule_param}`;
    return thisY >= today ? thisY : `${y + 1}-${d.schedule_param}`;
  }
  if (d.schedule === 'annual' || d.schedule === 'semiannual') {
    if (d.schedule_param === 'admission_anniversary' || d.schedule_param === 'hire_anniversary') return null; // per person
    const thisY = `${y}-11-11`;
    return thisY >= today ? thisY : `${y + 1}-11-11`;
  }
  return null;
}

export function whenWords(d) {
  if (d.trigger_kind === 'checklist') return 'Every shift (shift checklist)';
  if (d.trigger_kind === 'schedule') {
    const p = d.schedule_param;
    if (d.schedule === 'weekly') return 'Every Friday';
    if (d.schedule === 'monthly') return p === 'last' ? 'Last day of each month' : `By day ${Math.min(Number(p) || 1, 28)} of each month`;
    if (d.schedule === 'quarterly') return Number(p) ? `${p} days after each quarter ends` : 'By the end of each quarter';
    const each = d.schedule === 'semiannual' ? 'Every 6 months' : 'Every year';
    if (p === 'admission_anniversary') return `${each}, on each youth's / adult's admission anniversary`;
    if (p === 'hire_anniversary') return `${each}, on each staff member's hire anniversary`;
    if (/^\d{2}-\d{2}$/.test(p ?? '')) return `${each}, by ${new Date(`2027-${p}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`;
    return `${each}, by November 11 (policy review)`;
  }
  if (d.trigger_kind === 'event') {
    const what = String(d.event_key ?? '').replaceAll('_', ' ');
    const h = d.within_hours;
    return `When: ${what}${h != null ? ` — within ${h >= 48 ? `${Math.round(h / 24)} days` : `${h} hours`}` : ''}`;
  }
  if (d.trigger_kind === 'expiry') return `${d.remind_days ?? 30} days before something expires`;
  if (d.trigger_kind === 'plan_date') return 'On the date set in the plan';
  return 'Standing rule';
}

// The next 12 months: which duties fall due in each month (scheduled ones with a known date).
export function roadmap(duties, today) {
  const [y, m] = today.split('-').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const mm = ((m - 1 + i) % 12) + 1, yy = y + Math.floor((m - 1 + i) / 12);
    return { key: `${yy}-${String(mm).padStart(2, '0')}`, label: new Date(Date.UTC(yy, mm - 1, 15)).toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' }), items: [] };
  });
  const byKey = Object.fromEntries(months.map((x) => [x.key, x]));
  const end = `${months[11].key}-31`;
  for (const d of duties) {
    if (d.trigger_kind !== 'schedule' || d.schedule === 'weekly') continue;
    let from = today;
    for (let guard = 0; guard < 14; guard++) {
      const due = nextDue(d, from);
      if (!due || due > end) break;
      byKey[due.slice(0, 7)]?.items.push({ ...d, due });
      if (d.schedule === 'annual' || d.schedule === 'semiannual') break;
      from = addDaysISO(due, 1);
    }
  }
  for (const x of months) x.items.sort((a, b) => a.due.localeCompare(b.due));
  return months;
}
