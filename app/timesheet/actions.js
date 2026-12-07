'use server';
import { fail } from '@/lib/fail';
// Timesheets: clock in / out, fix, approve.
import { canPayroll, canApproveTime, canApproveOvertime } from '@/lib/levels';
import { redirect } from 'next/navigation';
import { overtimeMap } from '@/lib/overtime';
import { revalidatePath } from 'next/cache';
import { requireUser, requirePayroll } from '@/lib/auth';

const text = (formData, key) => {
  const v = formData.get(key);
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
};

export async function clockIn(formData) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const { data: open } = await supabase.from('time_entries').select('id').eq('profile_id', user.id).is('clock_out', null).maybeSingle();
  if (open) await fail('You are already clocked in.');
  const { error } = await supabase.from('time_entries').insert({
    profile_id: user.id, home_id: text(formData, 'home_id') ?? profile.home_id, notes: text(formData, 'notes'),
  });
  if (error) await fail('Could not clock in: ' + error.message);
  revalidatePath('/timesheet');
}

export async function clockOut(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const patch = { clock_out: new Date().toISOString(), break_minutes: Number(text(formData, 'break_minutes') ?? 0) };
  const notes = text(formData, 'notes');
  if (notes) patch.notes = notes;
  const { error } = await supabase.from('time_entries').update(patch).eq('id', text(formData, 'id')).eq('profile_id', user.id);
  if (error) await fail('Could not clock out: ' + error.message);
  revalidatePath('/timesheet');
}

// Add a missed punch by hand (Vancouver time). Managers can add for anyone.
export async function addTime(formData) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const isMgr = canPayroll(profile);
  const who = isMgr ? (text(formData, 'profile_id') ?? user.id) : user.id;
  const date = text(formData, 'date');
  const toTs = (d, t) => {
    // Interpret as Vancouver local time.
    const guess = new Date(`${d}T${t}:00Z`);
    const local = new Date(guess.toLocaleString('en-US', { timeZone: 'Etc/GMT+7' }));
    const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
    return new Date(guess.getTime() + (utc - local)).toISOString();
  };
  const start = toTs(date, text(formData, 'start'));
  let end = toTs(date, text(formData, 'end'));
  if (end <= start) end = new Date(new Date(end).getTime() + 86400000).toISOString();
  const { error } = await supabase.from('time_entries').insert({
    profile_id: who, home_id: text(formData, 'home_id'), clock_in: start, clock_out: end,
    break_minutes: Number(text(formData, 'break_minutes') ?? 0),
    notes: text(formData, 'notes') ?? 'Added by hand',
  });
  if (error) await fail('Could not add: ' + error.message);
  revalidatePath('/timesheet');
}

const isOtBoss = canApproveOvertime;

async function requireApprover() {
  const result = await requireUser(['admin', 'manager', 'staff']);
  if (!canApproveTime(result.profile)) redirect('/');
  return result;
}

// Overtime for each entry, counting every house (security-definer helper), a week either side.
async function overtimeFor(supabase, entries) {
  if (!entries.length) return new Map();
  const times = entries.map((e) => new Date(e.clock_in).getTime());
  const from = new Date(Math.min(...times) - 8 * 864e5).toISOString();
  const to = new Date(Math.max(...times) + 8 * 864e5).toISOString();
  const { data } = await supabase.rpc('hours_for_overtime', { p_people: [...new Set(entries.map((e) => e.profile_id))], p_from: from, p_to: to });
  return overtimeMap(data ?? entries);
}

const backTo = (fd, key, msg) => {
  revalidatePath('/timesheet');
  const q = new URLSearchParams({ ...(text(fd, 'p') && { p: text(fd, 'p') }), ...(text(fd, 'staff') && { staff: text(fd, 'staff') }), [key]: msg });
  redirect('/timesheet?' + q.toString() + (key === 'error' ? '' : '#approve'));
};

// Bulk approve: shifts without overtime only. Shifts with overtime wait for a Program Manager (Overtime check).
export async function approveTime(formData) {
  const { supabase, user } = await requireApprover();
  const ids = formData.getAll('id').filter((x) => typeof x === 'string');
  if (!ids.length) backTo(formData, 'error', 'Tick at least one shift.');
  const { data: sel } = await supabase.from('time_entries').select('id, profile_id, clock_in, clock_out, break_minutes')
    .in('id', ids).not('clock_out', 'is', null).is('approved_at', null);
  const ot = await overtimeFor(supabase, sel ?? []);
  const own = (sel ?? []).filter((e) => e.profile_id === user.id);
  const withOt = (sel ?? []).filter((e) => e.profile_id !== user.id && (ot.get(e.id) ?? 0) > 0);
  const okIds = (sel ?? []).filter((e) => e.profile_id !== user.id && !((ot.get(e.id) ?? 0) > 0)).map((e) => e.id);
  if (okIds.length) {
    const { error } = await supabase.from('time_entries').update({ approved_by: user.id, approved_at: new Date().toISOString(), ot_hours: 0 }).in('id', okIds);
    if (error) backTo(formData, 'error', 'Could not approve: ' + error.message);
  }
  const parts = [`Approved ${okIds.length} shift${okIds.length === 1 ? '' : 's'}.`];
  if (withOt.length) parts.push(`${withOt.length} with overtime ${withOt.length === 1 ? 'was' : 'were'} not approved — see ⚠ Overtime check (a Program Manager approves overtime).`);
  if (own.length) parts.push(`Your own ${own.length === 1 ? 'shift was' : 'shifts were'} skipped — a Program Manager approves them.`);
  backTo(formData, 'ok', parts.join(' '));
}

// Program Manager+ approves one shift with overtime, with a reason. Logged in the audit log.
export async function approveOvertime(formData) {
  const { supabase, user, profile } = await requireApprover();
  if (!isOtBoss(profile)) backTo(formData, 'error', 'Only a Program Manager or above can approve overtime.');
  const reason = text(formData, 'reason');
  const note = text(formData, 'note');
  if (!reason) backTo(formData, 'error', 'Choose a reason for the overtime.');
  if (/^Other/.test(reason) && !note) backTo(formData, 'error', 'Explain the reason in the note.');
  const { data: e } = await supabase.from('time_entries').select('id, profile_id, clock_in, clock_out, break_minutes, approved_at').eq('id', text(formData, 'id')).maybeSingle();
  if (!e || e.approved_at) backTo(formData, 'error', 'That shift is already approved or was removed.');
  if (e.profile_id === user.id) backTo(formData, 'error', 'You can’t approve your own hours.');
  const ot = (await overtimeFor(supabase, [e])).get(e.id) ?? 0;
  const { error } = await supabase.from('time_entries').update({
    approved_by: user.id, approved_at: new Date().toISOString(), ot_hours: ot,
    ot_reason: [reason, note].filter(Boolean).join(' — ').slice(0, 300), ot_by: user.id, ot_at: new Date().toISOString(),
  }).eq('id', e.id);
  if (error) backTo(formData, 'error', 'Could not approve: ' + error.message);
  backTo(formData, 'ok', `Overtime approved (${ot.toFixed(2)} h). It’s recorded with your name and reason.`);
}

export async function deleteTime(formData) {
  const { supabase } = await requirePayroll();
  const { error } = await supabase.from('time_entries').delete().eq('id', text(formData, 'delete_id'));
  if (error) await fail('Could not remove: ' + error.message);
  revalidatePath('/timesheet');
}
