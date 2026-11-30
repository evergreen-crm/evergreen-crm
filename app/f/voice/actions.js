'use server';
// 🗣️ My Voice – what a youth or adult can do on their own page (no staff account; link + PIN).
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { loadVoice, hashPin, checkPin, weakPin, startSession, endSession, hasSession, recordPinTry, KINDS } from '@/lib/voice';

const t = (fd, k, max = 3000) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null; };
const go = (token, view, msg, bad) => redirect(`/f/voice/${token}${view ? `?v=${view}` : '?'}${msg ? `${view ? '&' : ''}${bad ? 'e' : 'ok'}=${encodeURIComponent(msg)}` : ''}`);

async function signedIn(fd) {
  const token = t(fd, 'token', 60);
  const v = await loadVoice(token);
  if (!v) redirect('/f/voice/invalid');
  if (!(await hasSession(token))) go(token, null, 'Please enter your PIN again.', true);
  if ((await getCurrentUser()).profile) go(token, null);
  return { ...v, token };
}

export async function setPin(fd) {
  const token = t(fd, 'token', 60);
  const v = await loadVoice(token);
  if (!v) redirect('/f/voice/invalid');
  if ((await getCurrentUser()).profile) go(token, null);
  if (v.access.pin_hash) go(token, null, 'You already have a PIN. Enter it below.', true);
  const pin = t(fd, 'pin', 4) ?? '';
  const weak = weakPin(pin);
  if (weak) go(token, null, weak, true);
  if (pin !== t(fd, 'pin2', 4)) go(token, null, 'The two PINs didn’t match. Try again.', true);
  await v.admin.from('voice_access').update({ pin_hash: hashPin(pin), pin_set_at: new Date().toISOString(), fails: 0, locked_until: null, last_used_at: new Date().toISOString() }).eq('resident_id', v.resident.id);
  await startSession(token);
  go(token, null, 'Your PIN is set. Only you know it.');
}

export async function enterPin(fd) {
  const token = t(fd, 'token', 60);
  const v = await loadVoice(token);
  if (!v) redirect('/f/voice/invalid');
  if ((await getCurrentUser()).profile) go(token, null);
  if (v.access.locked_until && new Date(v.access.locked_until) > new Date()) go(token, null, 'Too many tries. Please wait a few minutes, or ask your Program Coordinator to reset your PIN.', true);
  const ok = checkPin(t(fd, 'pin', 4) ?? '', v.access.pin_hash);
  const msg = await recordPinTry(v.admin, v.access, ok);
  if (!ok) go(token, null, msg, true);
  await startSession(token);
  go(token, null);
}

export async function signOut(fd) {
  const token = t(fd, 'token', 60);
  await endSession(token);
  go(token, null, 'You are signed out. See you next time!');
}

export async function saveMood(fd) {
  const v = await signedIn(fd);
  const mood = t(fd, 'mood', 20);
  if (!['great', 'okay', 'not_good'].includes(mood)) go(v.token, null);
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });
  await v.admin.from('voice_moods').upsert({ resident_id: v.resident.id, home_id: v.resident.home_id, day, mood, created_at: new Date().toISOString() }, { onConflict: 'resident_id,day' });
  go(v.token, null, mood === 'not_good' ? 'Thank you for telling us. Would you like to say more? Tap “I want to say something”.' : 'Thanks for checking in! 💚');
}

// A message (typed and/or a voice note). Complaints also go into the complaints register.
export async function sendMessage(fd) {
  const v = await signedIn(fd);
  const kind = t(fd, 'kind', 20);
  if (!KINDS[kind]) go(v.token, 'say', 'Choose what you want to share.', true);
  const body = t(fd, 'body');
  const audio = t(fd, 'audio', 1_000_000);
  if (!body && !audio && kind !== 'unsafe') go(v.token, kind === 'plan' ? 'plan' : 'say', 'Write something or record a voice note first.', true);
  const sendTo = kind === 'unsafe' ? 'outside' : t(fd, 'send_to', 10) === 'outside' ? 'outside' : 'pc';
  const due = new Date(Date.now() + (kind === 'unsafe' ? 24 : 72) * 3600e3).toISOString();

  let audioPath = null;
  if (audio) {
    const m = /^data:(audio\/[\w.+-]+)(?:;[^,]*)?;base64,(.+)$/.exec(audio);
    if (!m) go(v.token, 'say', 'The voice note could not be saved. Please try again or type instead.', true);
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length > 700_000) go(v.token, 'say', 'That voice note is too long. Please keep it under 90 seconds.', true);
    const ext = m[1].includes('mp4') ? 'm4a' : m[1].includes('ogg') ? 'ogg' : 'webm';
    audioPath = `${v.resident.id}/${Date.now()}.${ext}`;
    const { error } = await v.admin.storage.from('voice-notes').upload(audioPath, bytes, { contentType: m[1].split(';')[0], upsert: false });
    if (error) go(v.token, 'say', 'The voice note could not be saved. Please type instead.', true);
  }

  const { data: msg, error } = await v.admin.from('voice_messages').insert({
    resident_id: v.resident.id, home_id: v.resident.home_id, kind, send_to: sendTo,
    body, audio_path: audioPath, due_at: due,
  }).select('id, ref').single();
  if (error) go(v.token, 'say', 'Sorry, that didn’t send. Please try again, or tell an adult you trust.', true);

  if (kind === 'complaint') {
    // Private complaints (sent "outside the house") keep their words in My Voice, where house staff can't see them.
    const summary = sendTo === 'outside'
      ? `Complaint sent privately through My Voice (ref. ${msg.ref}). Read it in My Voice – Program Manager and directors only.`
      : `From My Voice (ref. ${msg.ref}): ${body ?? 'voice note – listen in My Voice'}`;
    const { data: c } = await v.admin.from('complaints').insert({
      summary: summary.slice(0, 3000), channel: 'Client portal', from_who: `${v.name} (resident, My Voice)`,
      resident_id: v.resident.id, home_id: v.resident.home_id, told_can_go_to_funder: false,
    }).select('id').single();
    if (c?.id) await v.admin.from('voice_messages').update({ complaint_id: c.id }).eq('id', msg.id);
  }
  go(v.token, kind === 'unsafe' ? 'unsafe-sent' : 'messages', kind === 'unsafe' ? null : `Sent! Ref. ${msg.ref}. You’ll see the reply here.`);
}
