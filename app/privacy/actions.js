'use server';
// Privacy requests, breaches and record keeping (supabase/privacy.sql). Officers: admin and directors (level 4+).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { canPrivacy, pipaDue, REQUEST_KINDS, REQUESTER_TYPES, REQUEST_STATUSES, BREACH_STATUSES, INFO_TYPES } from '@/lib/privacy';
import { todayISO } from '@/lib/options';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

async function officer() {
  const r = await requireUser(['admin', 'manager', 'staff']);
  if (!canPrivacy(r.profile)) redirect('/');
  return r;
}

export async function addRequest(fd) {
  const { supabase, user } = await officer();
  const kind = text(fd, 'kind'); const type = text(fd, 'requester_type'); const name = text(fd, 'requester_name');
  const received = ISO.test(text(fd, 'received_on') ?? '') ? text(fd, 'received_on') : todayISO();
  if (!REQUEST_KINDS.includes(kind) || !REQUESTER_TYPES.includes(type) || !name) await fail('Choose the kind of request, who asked, and their name.');
  const { error } = await supabase.from('privacy_requests').insert({
    kind, requester_type: type, requester_name: name, received_on: received, due_on: pipaDue(received),
    resident_id: text(fd, 'resident_id'), details: text(fd, 'details'), handled_by: user.id,
  });
  if (error) await fail('Could not save the request: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy#requests');
}

export async function updateRequest(fd) {
  const { supabase, user } = await officer();
  const status = text(fd, 'status');
  if (!REQUEST_STATUSES.includes(status)) await fail('Choose a status.');
  const patch = { status, outcome: text(fd, 'outcome'), handled_by: user.id, updated_at: new Date().toISOString() };
  if (status === 'Extended') {
    const { data: r } = await supabase.from('privacy_requests').select('received_on').eq('id', text(fd, 'id')).maybeSingle();
    patch.extended_to = r ? pipaDue(r.received_on, 60) : null;   // PIPA allows up to 30 more days, with written notice to the person
  }
  if (['Completed', 'Refused in part', 'Referred to funder', 'Withdrawn'].includes(status)) {
    if (!patch.outcome) await fail('Write what was done (what was given, corrected, refused and why, or who it was referred to).');
    patch.responded_on = todayISO();
  }
  const { error } = await supabase.from('privacy_requests').update(patch).eq('id', text(fd, 'id'));
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy#requests');
}

// Any staff member: report a suspected privacy breach. The officers are alerted straight away.
export async function reportBreach(fd) {
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const what = text(fd, 'what_happened');
  if (!what || what.length < 15) await fail('Describe what happened (what information, who could see it, how).');
  const { error } = await supabase.from('privacy_breaches').insert({
    found_on: ISO.test(text(fd, 'found_on') ?? '') ? text(fd, 'found_on') : todayISO(),
    happened_on: ISO.test(text(fd, 'happened_on') ?? '') ? text(fd, 'happened_on') : null,
    what_happened: what, info_types: fd.getAll('info_types').filter((x) => INFO_TYPES.includes(x)),
    people_count: Number(text(fd, 'people_count')) || null, home_id: text(fd, 'home_id') ?? profile.home_id ?? null,
    contained: fd.get('contained') === 'on', contained_how: text(fd, 'contained_how'),
    reported_by: user.id, status: 'Reported',
  });
  if (error) await fail('Could not send the report: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy/report?sent=1');
}

export async function updateBreach(fd) {
  const { supabase, user } = await officer();
  const status = text(fd, 'status');
  if (!BREACH_STATUSES.includes(status)) await fail('Choose a status.');
  const risk = ['Low', 'Medium', 'High'].includes(text(fd, 'risk')) ? text(fd, 'risk') : null;
  const date = (k) => (ISO.test(text(fd, k) ?? '') ? text(fd, k) : null);
  const patch = {
    status, risk, risk_reasons: text(fd, 'risk_reasons'), contained: fd.get('contained') === 'on', contained_how: text(fd, 'contained_how'),
    people_told_on: date('people_told_on'), oipc_told_on: date('oipc_told_on'), funder_told_on: date('funder_told_on'),
    prevention: text(fd, 'prevention'), owner: user.id,
  };
  if (status === 'Closed') {
    if (!risk || !patch.prevention) await fail('Before closing: set the risk and write what will stop it happening again.');
    if (risk === 'High' && (!patch.people_told_on || !patch.oipc_told_on)) await fail('A high-risk breach must be reported to the people affected and to the Privacy Commissioner (OIPC) before it is closed. Enter both dates.');
    patch.closed_at = new Date().toISOString();
  }
  const { error } = await supabase.from('privacy_breaches').update(patch).eq('id', text(fd, 'id'));
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy#breaches');
}

export async function saveRetentionRule(fd) {
  const { supabase, user } = await officer();
  const years = Number(text(fd, 'years'));
  if (!Number.isInteger(years) || years < 0 || years > 100) await fail('Years must be a whole number.');
  const { error } = await supabase.from('retention_rules').update({
    years, action: text(fd, 'action'), confirmed: fd.get('confirmed') === 'on', updated_by: user.id, updated_at: new Date().toISOString(),
  }).eq('key', text(fd, 'key'));
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy#retention');
}

export async function recordRetention(fd) {
  const { supabase } = await officer();
  const decision = text(fd, 'decision');
  if (!['Keep longer', 'Archived', 'Returned to funder', 'Destroyed securely'].includes(decision)) await fail('Choose a decision.');
  const { error } = await supabase.from('retention_reviews').insert({
    subject_type: text(fd, 'subject_type'), subject_id: text(fd, 'subject_id'), subject_name: text(fd, 'subject_name'), decision, note: text(fd, 'note'),
  });
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/privacy');
  redirect('/privacy#retention');
}
