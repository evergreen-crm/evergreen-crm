'use server';
// Funder billing (supabase/billing-expenses.sql). Finance only: admin, CSO / CEO and the Payroll group.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { canFinance, RATE_UNITS, PAY_METHODS } from '@/lib/billing';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const num = (fd, k) => { const v = text(fd, k); const n = v == null ? null : Number(v); return Number.isFinite(n) ? n : null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const date = (fd, k) => (ISO.test(text(fd, k) ?? '') ? text(fd, k) : null);

async function finance() {
  const r = await requireUser(['admin', 'manager', 'staff']);
  if (!canFinance(r.profile)) redirect('/');
  return r;
}

export async function saveContract(fd) {
  const { supabase, user } = await finance();
  const unit = text(fd, 'rate_unit');
  if (!RATE_UNITS.includes(unit)) await fail('Choose how the contract pays.');
  const row = {
    funder_code: text(fd, 'funder_code'), contract_no: text(fd, 'contract_no'), home_id: text(fd, 'home_id'),
    service_type: text(fd, 'service_type'), rate: num(fd, 'rate'), rate_unit: unit, beds: num(fd, 'beds'),
    funded_hours_week: num(fd, 'funded_hours_week'), payment_days: num(fd, 'payment_days') ?? 30,
    start_date: date(fd, 'start_date'), end_date: date(fd, 'end_date'), renewal_date: date(fd, 'renewal_date'), notes: text(fd, 'notes'),
  };
  if (!row.funder_code || !row.home_id || !row.rate) await fail('Choose the funder and the house, and enter the rate.');
  if (!row.start_date) await fail('Enter the contract start date.');
  const id = text(fd, 'id');
  const { error } = id ? await supabase.from('contracts').update(row).eq('id', id) : await supabase.from('contracts').insert({ ...row, created_by: user.id });
  if (error) await fail('Could not save the contract: ' + error.message);
  revalidatePath('/billing');
  redirect('/billing#contracts');
}

export async function makeInvoice(fd) {
  const { supabase } = await finance();
  const from = date(fd, 'from'); const to = date(fd, 'to');
  if (!from || !to) await fail('Choose the dates.');
  const { data, error } = await supabase.rpc('billing_make_invoice', { p_contract: text(fd, 'contract_id'), p_from: from, p_to: to });
  if (error) await fail(error.message);
  redirect(`/billing/${data}`);
}

export async function saveLine(fd) {
  const { supabase } = await finance();
  const id = text(fd, 'line_id'); const inv = text(fd, 'invoice_id');
  if (fd.get('remove') === '1') {
    const { error } = await supabase.from('billing_lines').delete().eq('id', id);
    if (error) await fail(error.message);
  } else {
    const row = { description: text(fd, 'description'), quantity: num(fd, 'quantity') ?? 0, unit: text(fd, 'unit') ?? 'night', rate: num(fd, 'rate') ?? 0 };
    if (!row.description) await fail('Write a description.');
    const { error } = id ? await supabase.from('billing_lines').update(row).eq('id', id) : await supabase.from('billing_lines').insert({ ...row, invoice_id: inv, sort: 99 });
    if (error) await fail(error.message);
  }
  revalidatePath(`/billing/${inv}`);
  redirect(`/billing/${inv}`);
}

export async function invoiceAction(fd) {
  const { supabase } = await finance();
  const inv = text(fd, 'invoice_id'); const what = text(fd, 'what');
  let error;
  if (what === 'send') ({ error } = await supabase.rpc('billing_send', { p_invoice: inv }));
  else if (what === 'void') {
    if (!text(fd, 'reason')) await fail('Write why the invoice is voided.');
    ({ error } = await supabase.from('billing_invoices').update({ status: 'Void', notes: 'VOID: ' + text(fd, 'reason') }).eq('id', inv));
  } else if (what === 'notes') ({ error } = await supabase.from('billing_invoices').update({ notes: text(fd, 'notes'), bill_to: text(fd, 'bill_to') }).eq('id', inv));
  else if (what === 'delete') ({ error } = await supabase.from('billing_invoices').delete().eq('id', inv).eq('status', 'Draft'));
  if (error) await fail(error.message);
  revalidatePath('/billing');
  redirect(what === 'delete' ? '/billing#invoices' : `/billing/${inv}`);
}

export async function recordPayment(fd) {
  const { supabase } = await finance();
  const inv = text(fd, 'invoice_id'); const amount = num(fd, 'amount');
  if (!amount || amount <= 0) await fail('Enter the amount received.');
  const method = PAY_METHODS.includes(text(fd, 'method')) ? text(fd, 'method') : 'Other';
  const { error } = await supabase.from('billing_payments').insert({ invoice_id: inv, amount, paid_on: date(fd, 'paid_on') ?? new Date().toISOString().slice(0, 10), method, reference: text(fd, 'reference') });
  if (error) await fail(error.message);
  revalidatePath('/billing');
  redirect(`/billing/${inv}`);
}
