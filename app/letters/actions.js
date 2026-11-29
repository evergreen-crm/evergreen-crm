'use server';
// Letters centre: make a letter from the staff record, edit it, send it for e-signature (or issue it), cancel it,
// and – for staff – ask for an employment verification letter. The database decides who may do each step.
import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { LETTER_KINDS, letterContext, draftLetter, buildLetterPdf } from '@/lib/letters';
import { sendForSignature } from '@/app/sign/actions';
import { addDaysISO, todayISO } from '@/lib/options';
import { personLabel } from '@/lib/levels';

// The person to contact to confirm a letter: whoever makes it.
const contactOf = (p, u) => ({ contactName: p?.full_name ?? null, contactTitle: p ? personLabel(p) : null, contactEmail: p?.email ?? u?.email ?? null });

const go = (path, msg, bad) => redirect(`${path}${path.includes('?') ? '&' : '?'}${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}`);
const t = (fd, k, n = 300) => { const v = String(fd.get(k) ?? '').trim(); return v ? v.slice(0, n) : null; };
const dateOk = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function detailsFrom(fd) {
  return Object.fromEntries(Object.entries({
    effective: dateOk(t(fd, 'effective')), newPosition: t(fd, 'newPosition', 120), payText: t(fd, 'payText', 200), reason: t(fd, 'reason', 300),
    reportsTo: t(fd, 'reportsTo', 160), termYears: t(fd, 'termYears', 4), includePay: fd.get('includePay') === 'on' || undefined,
    includeHours: fd.get('includeHours') === 'on' || undefined, purpose: ['general', 'bank', 'immigration'].includes(t(fd, 'purpose')) ? t(fd, 'purpose') : undefined,
  }).filter(([, v]) => v != null && v !== undefined));
}

export async function createLetter(fd) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const person = t(fd, 'profile_id', 40);
  const kind = t(fd, 'kind', 40);
  if (!person || !LETTER_KINDS[kind]) go('/letters', 'Choose a person and a letter.', true);
  if (person === user.id) go('/letters', 'You cannot write a letter to yourself. Ask HR or your manager.', true);
  const details = { ...detailsFrom(fd), ...contactOf(profile, user) };
  const ctx = await letterContext(supabase, person, details);
  if (!ctx.person) go('/letters', 'That person was not found, or you cannot see their record.', true);
  const { title, body } = draftLetter(kind, ctx, details);
  const { data, error } = await supabase.from('staff_letters').insert({ profile_id: person, kind, title, body, details, status: 'Draft', created_by: user.id }).select('id').single();
  if (error) go('/letters', /row-level|policy/i.test(error.message) ? 'Only HR, Program Managers and above can make letters.' : error.message, true);
  revalidatePath('/letters');
  go(`/letters/${data.id}`, 'Draft made from the staff record. Check and edit it, then send it.');
}

// A staff member's request (Requested) becomes a draft with the standard text.
export async function startFromRequest(fd) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 40);
  const { data: l } = await supabase.from('staff_letters').select('*').eq('id', id).maybeSingle();
  if (!l) go('/letters', 'Letter not found.', true);
  const details = { ...(l.details ?? {}), ...contactOf(profile, user) };
  const ctx = await letterContext(supabase, l.profile_id, details);
  const { title, body } = draftLetter(l.kind, ctx, details);
  const { error } = await supabase.from('staff_letters').update({ title, body, details, status: 'Draft', updated_at: new Date().toISOString() }).eq('id', id);
  if (error) go(`/letters/${id}`, error.message, true);
  go(`/letters/${id}`, 'Draft made. Check it, then issue it.');
}

export async function saveLetter(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 40);
  const title = t(fd, 'title', 200);
  const body = String(fd.get('body') ?? '').slice(0, 20000);
  if (!title || !body.trim()) go(`/letters/${id}`, 'The letter needs a title and text.', true);
  const { error } = await supabase.from('staff_letters').update({ title, body, updated_at: new Date().toISOString() }).eq('id', id).in('status', ['Draft', 'Requested']);
  if (error) go(`/letters/${id}`, error.message, true);
  revalidatePath(`/letters/${id}`);
  go(`/letters/${id}`, 'Saved.');
}

export async function cancelLetter(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 40);
  const { error } = await supabase.from('staff_letters').update({ status: 'Cancelled', updated_at: new Date().toISOString() }).eq('id', id).in('status', ['Draft', 'Requested']);
  if (error) go(`/letters/${id}`, error.message, true);
  revalidatePath('/letters');
  go('/letters', 'Letter cancelled.');
}

export async function sendLetter(fd) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 40);
  const { data: l } = await supabase.from('staff_letters').select('*').eq('id', id).maybeSingle();
  if (!l || l.status !== 'Draft') go(`/letters/${id}`, 'Only a draft can be sent.', true);
  const kind = LETTER_KINDS[l.kind];
  const { bytes, fields, ctx } = await buildLetterPdf(supabase, l, profile);
  const fileName = `${l.title.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_').slice(0, 80)}.pdf`;
  const path = `${user.id}/${randomUUID()}-${fileName}`;
  const { error: up } = await supabase.storage.from('sign-docs').upload(path, bytes, { contentType: 'application/pdf' });
  if (up) go(`/letters/${id}`, 'Could not save the PDF: ' + up.message, true);
  let signId = null;
  if (kind.sign) {
    const res = await sendForSignature({
      title: l.title, category: kind.category, message: `Please read your letter${kind.charter ? ' and Schedule A (your role charter)' : ''} and sign it.`,
      due: addDaysISO(todayISO(), 14), home: ctx.person?.home_id ?? null,
      file_path: path, file_name: fileName, file_type: 'application/pdf', file_size: bytes.length,
      doc_hash: createHash('sha256').update(bytes).digest('hex'), signers: [l.profile_id], external: [], fields,
    });
    if (res?.error) go(`/letters/${id}`, res.error, true);
    signId = res.id ?? null;
  }
  const { error } = await supabase.from('staff_letters').update({ status: kind.sign ? 'Sent' : 'Issued', sign_request_id: signId, file_path: path, sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) go(`/letters/${id}`, error.message, true);
  revalidatePath('/letters'); revalidatePath(`/letters/${id}`);
  go(`/letters/${id}`, kind.sign ? `Sent to ${ctx.person?.full_name} for signature. They have 14 days; reminders are automatic.` : `Issued. ${ctx.person?.full_name} can download it from Letters.`);
}

export async function requestVerification(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.rpc('request_verification_letter', { note: t(fd, 'note', 500),
    purpose: ['general', 'bank', 'immigration'].includes(t(fd, 'purpose')) ? t(fd, 'purpose') : 'general',
    include_pay: fd.get('includePay') === 'on', include_hours: fd.get('includeHours') === 'on' });
  if (error) go('/letters', error.message, true);
  revalidatePath('/letters');
  go('/letters', 'Request sent to HR. You will see your letter here when it is ready.');
}
