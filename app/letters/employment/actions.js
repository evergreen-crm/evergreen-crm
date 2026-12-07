'use server';
// A staff member's own manager makes their employment letter (Dec 1, 2026). It is issued at once, signed
// "Human Resources Team" with the digital seal and a verification code. HR is told every time.
// Who may: supabase/letters-v2.sql (can_letter_for). The letter is stored like every other letter (staff_letters).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { randomInt } from 'node:crypto';
import { requireUser } from '@/lib/auth';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { letterContext, draftLetter, letterPdf, charterBytes, PURPOSES } from '@/lib/letters';

const t = (fd, k, max = 300) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null; };
const back = (msg, bad, extra = '') => redirect(`/letters/employment?${bad ? 'error' : 'ok'}=${encodeURIComponent(msg)}${extra}`);
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => `EV-${Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join('')}-${Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join('')}`;
const ROLE = (p) => p.role === 'admin' ? 'Administrator' : p.staff_group === 'hr' ? 'HR' : ({ 2: 'Program Coordinator', 3: 'Program Manager', 4: 'Director of Operations', 5: 'Executive Director', 6: 'CSO', 7: 'CEO' }[p.level] ?? 'Manager');

async function origin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  return host ? `${h.get('x-forwarded-proto') ?? 'https'}://${host}` : (process.env.SITE_URL || 'https://crm.evergreencommunitycare.com').replace(/\/$/, '');
}

export async function issueEmploymentLetter(fd) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const pid = t(fd, 'profile_id', 60);
  const purpose = PURPOSES[t(fd, 'purpose', 20)] ? t(fd, 'purpose', 20) : 'general';
  const includePay = fd.get('include_pay') === 'on';
  const includeHours = fd.get('include_hours') === 'on';
  if (!pid) back('Choose the staff member.', true);
  if (fd.get('consent') !== 'on') back('Tick the box to confirm the staff member asked for this letter (and agreed to what it shows).', true);
  const { data: ok } = await supabase.rpc('can_letter_for', { p_target: pid });
  if (!ok) back('You can only make employment letters for staff you manage.', true);
  if (!adminKey()) back('The portal’s server key is not set up.', true);
  const admin = createAdminClient();

  // Same rule as staff requests: letters only after 3 months of work.
  const { data: sd } = await admin.from('staff_details').select('hire_date').eq('profile_id', pid).maybeSingle();
  if (sd?.hire_date) {
    const from = new Date(`${sd.hire_date}T12:00:00Z`); from.setUTCMonth(from.getUTCMonth() + 3);
    if (from > new Date()) back(`Employment letters are available after 3 months of work – from ${from.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}.`, true);
  }

  const vcode = code();
  const verifyUrl = `${await origin()}/verify/letter/${vcode}`;
  const details = { purpose, includePay, includeHours, verifyCode: vcode, verifyUrl, issuedByRole: ROLE(profile), madeByManager: true };
  const ctx = await letterContext(admin, pid, details);
  details.position = ctx.position; details.personName = ctx.person?.full_name ?? '';
  const draft = draftLetter('verification', ctx, details);
  const now = new Date().toISOString();

  const { data: row, error } = await admin.from('staff_letters').insert({
    profile_id: pid, kind: 'verification', title: draft.title, body: draft.body, details, status: 'Issued',
    verify_code: vcode, created_by: user.id, sent_at: now, updated_at: now,
  }).select('id').single();
  if (error) back('The letter could not be saved: ' + error.message, true);

  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Vancouver' });
  const { bytes } = await letterPdf({ title: draft.title, body: draft.body, kind: 'verification', personName: details.personName, profileId: pid,
    issuerName: 'Human Resources Team', issuerTitle: null, date, seal: { code: vcode, url: verifyUrl },
    charterBytes: purpose === 'immigration' ? await charterBytes(admin, ctx.charter) : null });
  const path = `${pid}/letters/${row.id}.pdf`;
  const up = await admin.storage.from('sign-docs').upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (up.error) back('The PDF could not be saved. Please try again.', true);
  await admin.from('staff_letters').update({ file_path: path }).eq('id', row.id);

  // Tell the staff member, and HR (with who made it – the letter itself carries no personal names).
  const { data: hr } = await admin.from('profiles').select('id').eq('active', true).or('staff_group.eq.hr,role.eq.admin');
  const alerts = [{ profile_id: pid, title: '📄 Your employment letter is ready', body: 'Open Letters to download it. It carries a verification code anyone can check.', link: `/letters/${row.id}`, dedupe_key: `emp-letter:${row.id}:${pid}` }];
  for (const h of hr ?? []) if (h.id !== user.id) alerts.push({ profile_id: h.id, title: `📄 Employment letter issued for ${details.personName}`,
    body: `Made by their ${details.issuedByRole} (${profile.full_name}). Purpose: ${PURPOSES[purpose]}${includePay ? ', shows pay' : ''}. Code ${vcode}.`, link: `/letters/${row.id}`, dedupe_key: `emp-letter:${row.id}:${h.id}` });
  await admin.from('notifications').insert(alerts);

  revalidatePath('/letters/employment'); revalidatePath('/letters');
  back(`Employment letter issued for ${details.personName} (code ${vcode}). HR has been told.`, false, `&l=${row.id}`);
}

// Cancel a letter (e.g. issued by mistake): the verification page then shows it is no longer valid.
export async function cancelEmploymentLetter(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const id = t(fd, 'id', 60);
  if (!adminKey()) back('The portal’s server key is not set up.', true);
  const admin = createAdminClient();
  const { data: l } = await admin.from('staff_letters').select('id, profile_id, created_by, status').eq('id', id).maybeSingle();
  const { data: hrOk } = await supabase.rpc('is_hr_sender');
  if (!l || (l.created_by !== user.id && !hrOk)) back('Only the person who made the letter, or HR, can cancel it.', true);
  await admin.from('staff_letters').update({ status: 'Cancelled', updated_at: new Date().toISOString() }).eq('id', id);
  revalidatePath('/letters/employment');
  back('Letter cancelled. Its verification page now says it is no longer valid.');
}
