// 🗣️ My Voice helpers (Nov 30, 2026): personal link + 4-digit PIN for a youth or adult, and a short sign-in
// (30 minutes) kept in a signed cookie. Tables: supabase/my-voice.sql.
import 'server-only';
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';

export const TOKEN_RE = /^[0-9a-f]{48}$/;
export const newToken = () => randomBytes(24).toString('hex');
const SESSION_MIN = 30;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

export function hashPin(pin) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(String(pin), salt, 32).toString('hex')}`;
}
export function checkPin(pin, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  const a = Buffer.from(hex, 'hex');
  const b = scryptSync(String(pin), salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}
// A PIN like 1234, 1111 or 0000 is too easy to guess.
export function weakPin(pin) {
  if (!/^\d{4}$/.test(pin)) return 'Your PIN must be 4 numbers.';
  if (/^(\d)\1{3}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'That PIN is too easy to guess. Try different numbers.';
  return null;
}

const secret = () => createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || 'no-key').update('evergreen-my-voice-v1').digest();
const sign = (s) => createHmac('sha256', secret()).update(s).digest('base64url');
const cookieName = (token) => `mv_${token.slice(0, 12)}`;

export async function startSession(token) {
  const exp = Date.now() + SESSION_MIN * 60e3;
  const c = await cookies();
  c.set(cookieName(token), `${exp}.${sign(`${token}.${exp}`)}`, { httpOnly: true, secure: true, sameSite: 'lax', path: '/f/voice', maxAge: SESSION_MIN * 60 });
}
export async function endSession(token) {
  (await cookies()).set(cookieName(token), '', { path: '/f/voice', maxAge: 0 });
}
export async function hasSession(token) {
  const v = (await cookies()).get(cookieName(token))?.value;
  if (!v) return false;
  const [exp, sig] = v.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const want = sign(`${token}.${exp}`);
  return want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}

// The person behind a link (or null). Adults (CLBC) get the easy-read version.
export async function loadVoice(token) {
  if (!TOKEN_RE.test(token ?? '') || !adminKey()) return null;
  const admin = createAdminClient();
  const { data: a } = await admin.from('voice_access')
    .select('resident_id, token, pin_hash, fails, locked_until, residents(id, first_name, preferred_name, status, home_id, program, funder, care_type, homes(name, house_type, program))')
    .eq('token', token).maybeSingle();
  if (!a?.residents || a.residents.status === 'discharged') return null;
  const r = a.residents;
  const text = [r.program, r.funder, r.care_type, r.homes?.house_type, r.homes?.program].filter(Boolean).join(' ').toLowerCase();
  const adult = /clbc|adult/.test(text) && !/mcfd|youth|child/.test(text);
  return { admin, access: a, resident: r, name: r.preferred_name || r.first_name, adult };
}

export async function recordPinTry(admin, access, ok) {
  if (ok) {
    await admin.from('voice_access').update({ fails: 0, locked_until: null, last_used_at: new Date().toISOString() }).eq('resident_id', access.resident_id);
    return null;
  }
  const fails = (access.fails ?? 0) + 1;
  const lock = fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MIN * 60e3).toISOString() : null;
  await admin.from('voice_access').update({ fails: lock ? 0 : fails, locked_until: lock }).eq('resident_id', access.resident_id);
  return lock ? `Too many tries. Please wait ${LOCK_MIN} minutes, or ask your Program Coordinator to reset your PIN.` : `That PIN didn’t match. ${MAX_FAILS - fails} tries left.`;
}

export const KINDS = {
  idea: { icon: '💡', label: 'An idea' },
  worry: { icon: '😟', label: 'A worry' },
  complaint: { icon: '📣', label: 'A complaint' },
  thanks: { icon: '💚', label: 'A thank-you' },
  plan: { icon: '🎯', label: 'What I want in my plan' },
  unsafe: { icon: '🆘', label: 'I don’t feel safe' },
};
export const MOODS = { great: { icon: '😀', label: 'Great' }, okay: { icon: '😐', label: 'Okay' }, not_good: { icon: '😞', label: 'Not good' } };
