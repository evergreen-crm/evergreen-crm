'use server';
// 🎒 School tracker actions. The database decides who may do what (supabase/school-tracker.sql):
// staff of the house record attendance and upload; the PC and above edit school details.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { STATUS, SCHOOL_TYPES } from '@/lib/school';
import { todayISO } from '@/lib/options';

const t = (fd, k, max = 300) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null; };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
const isTime = (s) => /^\d{2}:\d{2}$/.test(s ?? '');
const back = (to, msg, bad) => redirect(`${to}${to.includes('?') ? '&' : '?'}${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);
const tabOf = (rid) => `/residents/${rid}?tab=school`;

export async function saveSchool(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const rid = t(fd, 'resident_id', 60);
  const type = SCHOOL_TYPES.includes(t(fd, 'school_type')) ? t(fd, 'school_type') : 'School';
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].filter((d) => fd.get(`day_${d}`) === 'on');
  const row = {
    resident_id: rid, school_type: type, school_name: t(fd, 'school_name', 160), grade: t(fd, 'grade', 30),
    enrolled_on: isDate(t(fd, 'enrolled_on')) ? t(fd, 'enrolled_on') : null,
    school_days: (days.length ? days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']).join(','),
    start_time: isTime(t(fd, 'start_time')) ? t(fd, 'start_time') : null, end_time: isTime(t(fd, 'end_time')) ? t(fd, 'end_time') : null,
    transport: t(fd, 'transport', 160), iep: fd.get('iep') === 'on', iep_review_on: isDate(t(fd, 'iep_review_on')) ? t(fd, 'iep_review_on') : null,
    contact_name: t(fd, 'contact_name', 120), contact_role: t(fd, 'contact_role', 120), contact_phone: t(fd, 'contact_phone', 40),
    contact_email: t(fd, 'contact_email', 200), notes: t(fd, 'notes', 2000), updated_by: user.id, updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('resident_school').upsert(row, { onConflict: 'resident_id' });
  revalidatePath(`/residents/${rid}`);
  if (error) back(tabOf(rid), error.message.includes('row-level') ? 'Only the house’s Program Coordinator or a manager can change school details.' : error.message, true);
  back(tabOf(rid), 'School details saved.');
}

// One day for one youth (from the resident's tab or the house's "School today" page).
export async function recordDay(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const rid = t(fd, 'resident_id', 60);
  const day = isDate(t(fd, 'day')) ? t(fd, 'day') : todayISO();
  const status = t(fd, 'status', 40);
  const to = t(fd, 'back', 200) ?? tabOf(rid);
  if (!STATUS[status]) back(to, 'Choose what happened at school.', true);
  if (day > todayISO()) back(to, 'You can’t record a day in the future.', true);
  if (['Suspended', 'Absent – unexcused', 'Left early'].includes(status) && !t(fd, 'note') && fd.get('quick') !== '1') back(to, 'Add a short note for this one (what happened).', true);
  const { error } = await supabase.from('school_days').upsert({
    resident_id: rid, day, status, note: t(fd, 'note', 1000), recorded_by: user.id, updated_at: new Date().toISOString(),
  }, { onConflict: 'resident_id,day' });
  revalidatePath(`/residents/${rid}`); revalidatePath('/school');
  if (error) back(to, error.message.includes('row-level') ? 'You can only record school days for youth in your house.' : error.message, true);
  back(to, status === 'Suspended' ? 'Recorded. The PC has been told – upload the school’s letter and let the social worker know today.' : 'Recorded.');
}

