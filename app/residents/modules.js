'use server';
import { fail } from '@/lib/fail';
// Medications (MAR), goals, documents and family messages: saving.
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { todayISO } from '@/lib/options';

const text = (formData, key) => {
  const v = formData.get(key);
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
};
const refresh = (id) => revalidatePath(`/residents/${id}`);
const num = (formData, key) => { const v = text(formData, key); const n = v == null ? null : Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };

// ---------- Medications ----------
export async function addMedication(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const isPrn = formData.get('is_prn') === 'on';
  const times = isPrn ? [] : (text(formData, 'times') ?? '')
    .split(/[,\s]+/).filter(Boolean)
    .map((t) => { const [h, m = '00'] = t.split(':'); return `${String(Number(h)).padStart(2, '0')}:${m.padStart(2, '0').slice(0, 2)}`; })
    .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
    .sort();
  if (!isPrn && times.length === 0) await fail('Add at least one time (for example 08:00, 20:00), or tick "As needed (PRN)".');
  const { error } = await supabase.from('medications').insert({
    resident_id: residentId,
    name: text(formData, 'name'),
    dose: text(formData, 'dose'),
    route: text(formData, 'route'),
    times,
    is_prn: isPrn,
    instructions: text(formData, 'instructions'),
    prescriber: text(formData, 'prescriber'),
    start_date: text(formData, 'start_date'),
    controlled: formData.get('controlled') === 'on',
    supply_count: num(formData, 'supply_count'),
    refill_at: num(formData, 'refill_at'),
    pharmacy: text(formData, 'pharmacy'),
    created_by: user.id,
  });
  if (error) await fail('Could not add medication: ' + error.message);
  refresh(residentId);
}

export async function stopMedication(formData) {
  const { supabase } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const active = formData.get('active') === 'true';
  const { error } = await supabase.from('medications')
    .update({ active, end_date: active ? null : todayISO() }).eq('id', text(formData, 'id'));
  if (error) await fail('Could not update medication: ' + error.message);
  refresh(residentId);
}

export async function recordDose(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const residentId = text(formData, 'resident_id');
  const status = text(formData, 'status');
  const reason = text(formData, 'reason');
  const prn = !text(formData, 'scheduled_time');
  if ((prn || status !== 'Given') && !reason) await fail(prn ? 'Please write why the PRN was given.' : `Please write a reason for "${status}".`);
  const { error } = await supabase.from('med_administrations').insert({
    medication_id: text(formData, 'medication_id'),
    resident_id: residentId,
    admin_date: text(formData, 'admin_date') ?? todayISO(),
    scheduled_time: text(formData, 'scheduled_time'),
    status,
    reason,
    given_by: user.id,
  });
  if (error) {
    if (error.code === '23505') await fail('This dose has already been signed for.');
    await fail('Could not save: ' + error.message);
  }
  refresh(residentId);
}

// ---------- Medication safety (supabase/med-safety.sql) ----------
// Count a controlled medication with a witness. A wrong count starts a Medication error incident.
export async function countMedication(formData) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const residentId = text(formData, 'resident_id');
  const counted = num(formData, 'counted');
  if (counted == null) await fail('Enter the number you counted.');
  const { error } = await supabase.rpc('record_med_count', { p_med: text(formData, 'medication_id'), p_counted: counted, p_witness: text(formData, 'witness'), p_note: text(formData, 'note') });
  if (error) await fail(error.message);
  refresh(residentId);
}

// A pharmacy refill arrived.
export async function refillMedication(formData) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const residentId = text(formData, 'resident_id');
  const qty = num(formData, 'qty');
  if (!qty) await fail('Enter how many doses arrived.');
  const { error } = await supabase.rpc('record_med_refill', { p_med: text(formData, 'medication_id'), p_qty: qty, p_note: text(formData, 'note') });
  if (error) await fail(error.message);
  refresh(residentId);
}

// PRN follow-up: did it work?
export async function prnFollowUp(formData) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const residentId = text(formData, 'resident_id');
  const effect = [text(formData, 'result'), text(formData, 'effect')].filter(Boolean).join(' — ');
  const { error } = await supabase.rpc('record_prn_effect', { p_admin: text(formData, 'id'), p_effect: effect });
  if (error) await fail(error.message);
  refresh(residentId);
}

// Supply settings for a medication (manager).
export async function setMedSupply(formData) {
  const { supabase } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const { error } = await supabase.from('medications').update({
    controlled: formData.get('controlled') === 'on', refill_at: num(formData, 'refill_at'), pharmacy: text(formData, 'pharmacy'),
  }).eq('id', text(formData, 'id'));
  if (error) await fail('Could not save: ' + error.message);
  refresh(residentId);
}

// ---------- Goals ----------
export async function addGoal(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const { error } = await supabase.from('goals').insert({
    resident_id: residentId,
    title: text(formData, 'title'),
    domain: text(formData, 'domain'),
    description: text(formData, 'description'),
    target_date: text(formData, 'target_date'),
    review_date: text(formData, 'review_date'),
    created_by: user.id,
  });
  if (error) await fail('Could not add goal: ' + error.message);
  refresh(residentId);
}

// A goal review: when it was reviewed, the next review date, and what was decided.
export async function recordGoalReview(formData) {
  const { supabase, user } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const { error } = await supabase.from('goals').update({
    reviewed_on: text(formData, 'reviewed_on'),
    review_date: text(formData, 'review_date'),
    review_note: text(formData, 'review_note'),
    reviewed_by: user.id,
  }).eq('id', text(formData, 'id'));
  if (error) await fail('Could not record the review: ' + error.message);
  refresh(residentId);
}

export async function setGoalStatus(formData) {
  const { supabase } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const patch = { status: text(formData, 'status') };
  if (formData.has('domain')) patch.domain = text(formData, 'domain');
  const { error } = await supabase.from('goals').update(patch).eq('id', text(formData, 'id'));
  if (error) await fail('Could not update goal: ' + error.message);
  refresh(residentId);
}

// ---------- Documents (the file itself is uploaded from the browser first) ----------
export async function addDocument(info) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.from('documents').insert({
    home_id: info.home_id,
    resident_id: info.resident_id ?? null,
    title: info.title,
    category: info.category ?? null,
    file_path: info.file_path,
    file_size: info.file_size ?? null,
    uploaded_by: user.id,
  });
  if (error) {
    await supabase.storage.from('documents').remove([info.file_path]);
    return { error: error.message };
  }
  if (info.resident_id) refresh(info.resident_id);
  return { ok: true };
}

export async function deleteDocument(formData) {
  const { supabase } = await requireUser(['admin', 'manager']);
  const residentId = text(formData, 'resident_id');
  const id = text(formData, 'id');
  const { data: doc } = await supabase.from('documents').select('file_path').eq('id', id).maybeSingle();
  if (doc) await supabase.storage.from('documents').remove([doc.file_path]);
  const { error } = await supabase.from('documents').delete().eq('id', id);
  if (error) await fail('Could not remove: ' + error.message);
  if (residentId) refresh(residentId);
}

// ---------- Family messages ----------
export async function sendMessage(formData) {
  const { supabase, user } = await requireUser();
  const residentId = text(formData, 'resident_id');
  const body = text(formData, 'body');
  if (!body) return;
  const { error } = await supabase.from('messages').insert({ resident_id: residentId, sender_id: user.id, body });
  if (error) await fail('Could not send: ' + error.message);
  refresh(residentId);
}
