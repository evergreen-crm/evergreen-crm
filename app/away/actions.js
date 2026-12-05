'use server';
// 🏖 Youth away: log and cancel (supabase/youth-away.sql).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { after } from 'next/server';
import { flushOutbox } from '@/lib/emailOutbox';

const t = (fd, k, n = 500) => { const v = String(fd.get(k) ?? '').trim(); return v ? v.slice(0, n) : null; };
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
const REASONS = ['Family or home visit', 'Respite or camp', 'Hospital', 'Other'];
const plain = (e) => (/row-level/i.test(e.message) ? 'You can only log an away for a youth at your house.'
  : /relation .*resident_away|Could not find/i.test(e.message) ? 'Run supabase/youth-away.sql first.' : e.message.replace(/^.*?ERROR:\s*/, ''));

function back(to, msg, err) {
  const u = new URL(to, 'http://x');
  u.searchParams.set(err ? 'error' : 'ok', msg);
  redirect(u.pathname + u.search);
}

export async function logAway(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const rid = t(fd, 'resident_id', 60);
  const to = t(fd, 'back_to', 200) ?? `/residents/${rid}?tab=away`;
  const from = t(fd, 'away_from'), backOn = t(fd, 'back_on');
  if (!isDate(from) || !isDate(backOn)) back(to, 'Enter the day they leave and the day they are back.', true);
  if (backOn <= from) back(to, 'The day they are back must be after the day they leave.', true);
  const reason = REASONS.includes(t(fd, 'reason')) ? t(fd, 'reason') : 'Other';
  const { error } = await supabase.from('resident_away').insert({
    resident_id: rid, away_from: from, back_on: backOn, reason, staff_with_youth: fd.get('staff_with_youth') === 'on', notes: t(fd, 'notes'),
  });
  if (error) back(to, plain(error), true);
  after(() => flushOutbox('urgent').catch(() => null));
  revalidatePath(`/residents/${rid}`); revalidatePath('/away'); revalidatePath('/board');
  back(to, 'Away saved. The house leaders were told, and the staffing check shows those days.');
}

export async function cancelAway(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 60), to = t(fd, 'back_to', 200) ?? '/away';
  const { error } = await supabase.from('resident_away').update({ cancelled_at: new Date().toISOString() }).eq('id', id);
  if (error) back(to, plain(error), true);
  revalidatePath('/away'); revalidatePath('/board');
  back(to, 'Away cancelled.');
}

// Release a relief (casual) shift that isn't needed while youth are away (24+ hours ahead). The worker is told at once.
export async function releaseRelief(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const to = t(fd, 'back_to', 200) ?? '/away';
  const { error } = await supabase.rpc('release_relief_shift', { p_shift: t(fd, 'shift_id', 60) });
  if (error) back(to, /Could not find|release_relief/.test(error.message) ? 'Run supabase/youth-away-duties.sql first.' : plain(error), true);
  after(() => flushOutbox('urgent').catch(() => null));
  revalidatePath('/away'); revalidatePath('/schedule');
  back(to, 'Relief shift released. The relief worker was told right away.');
}
