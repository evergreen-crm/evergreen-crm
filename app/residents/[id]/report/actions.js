'use server';
// Monthly progress report: save the coordinator's words, sign, record that it was sent, reopen (PM+).
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };

export async function saveMonthly(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const rid = text(fd, 'resident_id'), m = text(fd, 'month'), step = text(fd, 'step') ?? 'save';
  if (!rid || !/^\d{4}-\d{2}$/.test(m ?? '')) await fail('Missing person or month.');
  const back = `/residents/${rid}/report?m=${m}`;
  const words = { summary: text(fd, 'summary'), highlights: text(fd, 'highlights'), concerns: text(fd, 'concerns'), next_steps: text(fd, 'next_steps'), person_view: text(fd, 'person_view') };
  const { data: cur } = await supabase.from('monthly_reports').select('id, status').eq('resident_id', rid).eq('month', `${m}-01`).maybeSingle();
  let error;
  if (step === 'reopen') {
    ({ error } = await supabase.from('monthly_reports').update({ status: 'Draft' }).eq('id', cur?.id).select('id').single());
  } else if (step === 'sent') {
    ({ error } = await supabase.from('monthly_reports').update({ status: 'Sent', sent_to: text(fd, 'sent_to'), sent_on: text(fd, 'sent_on') }).eq('id', cur?.id).select('id').single());
  } else {
    if (cur) ({ error } = await supabase.from('monthly_reports').update(words).eq('id', cur.id).select('id').single());
    else ({ error } = await supabase.from('monthly_reports').insert({ resident_id: rid, month: `${m}-01`, ...words }));
    if (!error && step === 'sign') {
      const { data: row } = await supabase.from('monthly_reports').select('id').eq('resident_id', rid).eq('month', `${m}-01`).single();
      ({ error } = await supabase.from('monthly_reports').update({ status: 'Signed' }).eq('id', row.id).select('id').single());
    }
  }
  if (error) await fail(/row-level|permission|coerce|0 rows/i.test(error.message) ? 'Only the house Program Coordinator, a Program Manager or a director can write and sign this report.' : error.message);
  revalidatePath(back);
  redirect(`${back}&done=${step}`);
}
