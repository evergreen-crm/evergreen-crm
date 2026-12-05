'use server';
// 🔁 Who covers what: add or end a duty cover (supabase/duty-cover.sql).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { after } from 'next/server';
import { flushOutbox } from '@/lib/emailOutbox';

const t = (fd, k, n = 300) => { const v = String(fd.get(k) ?? '').trim(); return v ? v.slice(0, n) : null; };
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
const go = (msg, err) => redirect(`/duty-cover?${err ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);
const plain = (e) => (/row-level/i.test(e.message) ? 'Only a Program Manager, a director, the CEO or the Administrator can set cover.'
  : /duty_covers/.test(e.message) ? 'Run supabase/duty-cover.sql first.' : e.message);

export async function addCover(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const row = {
    owner_role: t(fd, 'owner_role', 40), home_id: t(fd, 'home_id', 60), covered_by: t(fd, 'covered_by', 60), instead_of: t(fd, 'instead_of', 60),
    starts_on: isDate(t(fd, 'starts_on')) ? t(fd, 'starts_on') : undefined, ends_on: isDate(t(fd, 'ends_on')) ? t(fd, 'ends_on') : null, reason: t(fd, 'reason'),
  };
  if (!row.owner_role || !row.covered_by) go('Choose the role and the person covering.', true);
  if (row.ends_on && row.starts_on && row.ends_on < row.starts_on) go('The end date must be after the start date.', true);
  const { error } = await supabase.from('duty_covers').insert(row);
  if (error) go(plain(error), true);
  after(() => flushOutbox().catch(() => null));
  revalidatePath('/duty-cover'); revalidatePath('/my-duties');
  go('Cover saved. The person covering was told; new tasks for that role go to them.');
}

export async function endCover(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.from('duty_covers').update({ ended_at: new Date().toISOString() }).eq('id', t(fd, 'id', 60));
  if (error) go(plain(error), true);
  revalidatePath('/duty-cover'); revalidatePath('/my-duties');
  go('Cover ended. Tasks go back to the usual person from now on.');
}
