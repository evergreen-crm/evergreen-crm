'use server';
// Reset someone's authenticator (lost or new phone). Administrator only; uses the server-only admin key.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { createAdminClient } from '@/lib/supabase/admin';

export async function resetMfa(fd) {
  const { user } = await requireUser(['admin']);
  const uid = String(fd.get('profile_id') ?? '');
  if (!uid || uid === user.id) await fail('Choose a person (to reset your own, remove it on the Two-step sign-in page).');
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: uid });
  if (error) await fail('Could not read their authenticator: ' + error.message);
  for (const f of data?.factors ?? []) {
    const { error: e2 } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: uid });
    if (e2) await fail('Could not reset: ' + e2.message);
  }
  await admin.from('audit_log').insert({ table_name: 'two_step_sign_in_reset', action: 'DELETE', record_id: uid, changed_by: user.id }).then(() => {}, () => {});
  revalidatePath('/admin/mfa');
  redirect('/admin/mfa?reset=1');
}
