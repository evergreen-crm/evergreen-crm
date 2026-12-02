'use server';
// 📞 On-call schedule changes. The database decides who may change what (supabase/on-call.sql).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { bcToISO, bcWhen } from '@/lib/onCall';

const t = (fd, k, max = 300) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null; };
const back = (msg, bad) => redirect(`/on-call?${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);

export async function addOnCall(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const home = t(fd, 'home_id', 60);
  const who = t(fd, 'profile_id', 60);
  const role = t(fd, 'role', 10) === 'backup' ? 'backup' : 'primary';
  const from = bcToISO(t(fd, 'from', 20)), to = bcToISO(t(fd, 'to', 20));
  if (!who) back('Choose who is on call.', true);
  if (!from || !to) back('Choose when it starts and ends.', true);
  if (new Date(to) <= new Date(from)) back('The end must be after the start.', true);
  if (new Date(to) - new Date(from) > 31 * 86400e3) back('One entry can be at most 31 days. Add more entries for longer.', true);
  if (new Date(to) < new Date()) back('That time is already over.', true);
  const { error } = await supabase.from('on_call').insert({ home_id: home === 'all' ? null : home, profile_id: who, role, starts_at: from, ends_at: to, note: t(fd, 'note', 200) });
  revalidatePath('/on-call');
  if (error) back(error.message.includes('row-level') ? 'Only directors, the Administrator, or a Program Manager for their own houses can change the on-call schedule.' : error.message, true);
  back(`Added: on call ${bcWhen(from)} to ${bcWhen(to)}.`);
}

export async function removeOnCall(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 60);
  const { data: row } = await supabase.from('on_call').select('starts_at, ends_at').eq('id', id).maybeSingle();
  if (!row) back('Not found.', true);
  // A shift that has started is ended now instead of removed, so the record of who was on call stays.
  const started = new Date(row.starts_at) <= new Date();
  const { error } = started
    ? await supabase.from('on_call').update({ ends_at: new Date().toISOString() }).eq('id', id)
    : await supabase.from('on_call').delete().eq('id', id);
  revalidatePath('/on-call');
  if (error) back(error.message.includes('row-level') ? 'You can’t change this entry.' : error.message, true);
  back(started ? 'Ended now. The record of who was on call is kept.' : 'Removed.');
}
