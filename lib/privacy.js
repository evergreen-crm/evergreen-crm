// Privacy requests, breaches and record keeping (supabase/privacy.sql).
import { bcStatHolidays } from '@/lib/payroll';
import { levelOf, groupOf } from '@/lib/levels';

export const canPrivacy = (p) => p?.role === 'admin' || (levelOf(p) >= 4 && !groupOf(p));

export const REQUEST_KINDS = ['See my information', 'Correct my information', 'Withdraw consent', 'Privacy complaint'];
export const REQUESTER_TYPES = ['Youth or adult in care', 'Parent or guardian', 'Staff or former staff', 'Applicant', 'Other'];
export const REQUEST_STATUSES = ['Received', 'In progress', 'Extended', 'Referred to funder', 'Completed', 'Refused in part', 'Withdrawn'];
export const OPEN_REQUEST = ['Received', 'In progress', 'Extended'];
export const INFO_TYPES = ['Names / contact details', 'Health or medication', 'Incident or behaviour notes', 'Case or court information', 'School information', 'Photos', 'Staff HR or pay', 'ID numbers (PHN, SIN, licence)', 'Banking', 'Passwords / sign-in'];
export const BREACH_STATUSES = ['Reported', 'Contained', 'Assessed', 'Closed'];

// B.C. PIPA: answer within 30 days, where a "day" does not include a Saturday or a holiday (Sundays are holidays).
export function pipaDue(received, days = 30) {
  const hol = new Set([0, 1].flatMap((k) => bcStatHolidays(Number(received.slice(0, 4)) + k).map(([d]) => d)));
  const d = new Date(received + 'T12:00:00Z');
  let n = 0;
  while (n < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6 && !hol.has(iso)) n += 1;
  }
  return d.toISOString().slice(0, 10);
}
