'use server';
// Impact Score (policy ECC-HR-PERF-2026-001): supervisor ratings, excusing a miss, and recalculating now.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { createAdminClient } from '@/lib/supabase/admin';
import { CARDS, computeMonth, monthStart } from '@/lib/impactScore';

const back = (path, msg, bad) => redirect(`${path}${path.includes('?') ? '&' : '?'}${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);

export async function saveRatings(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const person = String(fd.get('profile_id') ?? '');
  const month = monthStart(new Date(`${String(fd.get('month') ?? '').slice(0, 10)}T12:00:00Z`));
  const card = CARDS[String(fd.get('card') ?? '')];
  const path = `/impact/${person}?month=${month}`;
  if (!card || person === user.id) back(path, 'You cannot rate this person.', true);
  const { data: can } = await supabase.rpc('can_rate_impact', { target: person });
  if (!can) back(path, 'You cannot rate this person. Their supervisor, the Program Manager or HR rates them.', true);
  const rows = [];
  for (const pt of card.parts.filter((x) => x.src !== 'auto')) {
    const r = Number(fd.get(`r_${pt.key}`) || 0);
    const note = String(fd.get(`n_${pt.key}`) ?? '').trim() || null;
    if (!r) continue;
    if (r <= 2 && !note) back(path, `“${pt.label}” is rated ${r}: add a short reason the staff member will see.`, true);
    rows.push({ profile_id: person, month, part_key: pt.key, rating: r, note, rated_by: user.id, rated_at: new Date().toISOString() });
  }
  if (!rows.length) back(path, 'Choose at least one rating.', true);
  const { error } = await supabase.from('impact_ratings').upsert(rows, { onConflict: 'profile_id,month,part_key' });
  if (error) back(path, error.message, true);
  await computeMonth(createAdminClient(), month).catch(() => null);
  revalidatePath('/impact'); revalidatePath(`/impact/${person}`); revalidatePath('/my-score');
  back(path, `Saved ${rows.length} rating(s). The score is updated.`);
}

export async function excuseItem(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const person = String(fd.get('profile_id') ?? '');
  const month = String(fd.get('month') ?? '');
  const path = `/impact/${person}?month=${month}`;
  const reason = String(fd.get('reason') ?? '').trim();
  const { error } = await supabase.rpc('excuse_action_item', { item: String(fd.get('item') ?? ''), reason: reason || null });
  if (error) back(path, error.message, true);
  await computeMonth(createAdminClient(), month).catch(() => null);
  revalidatePath(`/impact/${person}`); revalidatePath('/my-score');
  back(path, reason ? 'Marked as excused – it no longer counts against the score.' : 'Excuse removed.');
}

export async function recalcNow(fd) {
  const { profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!(profile.role === 'admin' || levelOf(profile) >= 3 || groupOf(profile) === 'hr')) back('/impact', 'Only HR, Program Managers and above can recalculate.', true);
  const month = String(fd.get('month') ?? '') || monthStart();
  try { await computeMonth(createAdminClient(), month); } catch (e) { back('/impact', 'Could not calculate: ' + e.message, true); }
  revalidatePath('/impact'); revalidatePath('/my-score');
  back(`/impact?month=${month}`, 'Scores recalculated.');
}
