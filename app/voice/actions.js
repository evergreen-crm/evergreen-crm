'use server';
// 🗣️ My Voice – staff side: reply, close, and each resident's card (link, QR code, PIN reset).
// Who may read a message is decided by the database (voice_can_read in supabase/my-voice.sql).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { newToken } from '@/lib/voice';

const t = (fd, k, max = 3000) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null; };
const back = (q, msg, bad) => redirect(`/voice?${q ? q + '&' : ''}${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);

export async function replyVoice(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 60);
  const close = fd.get('close') === '1';
  const { error } = await supabase.rpc('voice_reply', { p_message: id, p_body: t(fd, 'body') ?? '', p_close: close });
  revalidatePath('/voice');
  if (error) back(`m=${id}`, error.message, true);
  back(`m=${id}`, close ? 'Closed. The resident can still see the conversation.' : 'Reply sent. The resident will see it on their My Voice page.');
}

async function canManage(supabase, rid) {
  const { data: ok } = await supabase.rpc('can_manage_workers', { rid });
  if (!ok) back(`r=${rid}`, 'Only the house’s Program Coordinator, a manager or the Administrator can set up My Voice.', true);
  if (!adminKey()) back(`r=${rid}`, 'The portal’s server key is not set up.', true);
}

// Make the card (first time) or replace the link (the old link and PIN stop working).
export async function makeVoiceLink(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const rid = t(fd, 'resident_id', 60);
  await canManage(supabase, rid);
  const admin = createAdminClient();
  const { error } = await admin.from('voice_access').upsert({
    resident_id: rid, token: newToken(), pin_hash: null, pin_set_at: null, fails: 0, locked_until: null, created_by: user.id, created_at: new Date().toISOString(),
  }, { onConflict: 'resident_id' });
  revalidatePath('/voice');
  if (error) back(`r=${rid}`, error.message, true);
  back(`r=${rid}`, 'My Voice card is ready. Print it or show the QR code; the resident chooses their own PIN the first time.');
}

export async function resetVoicePin(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const rid = t(fd, 'resident_id', 60);
  await canManage(supabase, rid);
  const { error } = await createAdminClient().from('voice_access').update({ pin_hash: null, pin_set_at: null, fails: 0, locked_until: null }).eq('resident_id', rid);
  revalidatePath('/voice');
  if (error) back(`r=${rid}`, error.message, true);
  back(`r=${rid}`, 'PIN cleared. Next time the resident opens My Voice, they choose a new PIN. Their messages are kept.');
}
