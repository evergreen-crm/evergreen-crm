'use server';
// House expenses (supabase/billing-expenses.sql): staff submit with a receipt; PC (≤ $250), PM, directors approve;
// finance marks staff reimbursements paid, sets monthly budgets and records petty-cash top-ups.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/fail';
import { EXPENSE_CATEGORIES, PAID_WITH } from '@/lib/billing';

const text = (fd, k) => { const v = fd.get(k); return typeof v === 'string' && v.trim() ? v.trim() : null; };
const num = (fd, k) => { const v = text(fd, k); const n = v == null ? null : Number(v); return Number.isFinite(n) ? n : null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const back = (fd) => { const h = text(fd, 'home'); const m = text(fd, 'month'); const q = new URLSearchParams({ ...(h && { home: h }), ...(m && { month: m }) }); return '/expenses' + (q.toString() ? '?' + q : ''); };

export async function submitExpense(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const amount = num(fd, 'amount');
  const category = text(fd, 'category'); const paidWith = text(fd, 'paid_with');
  if (!amount || amount <= 0) await fail('Enter the amount.');
  if (!EXPENSE_CATEGORIES.includes(category) || !PAID_WITH.includes(paidWith)) await fail('Choose the category and how it was paid.');
  if (!text(fd, 'receipt_path') && !text(fd, 'no_receipt')) await fail('Add a photo of the receipt, or explain why there is none.');
  const { error } = await supabase.from('house_expenses').insert({
    home_id: text(fd, 'home_id'), spent_on: ISO.test(text(fd, 'spent_on') ?? '') ? text(fd, 'spent_on') : new Date().toISOString().slice(0, 10),
    amount, category, paid_with: paidWith, vendor: text(fd, 'vendor'),
    description: [text(fd, 'description'), text(fd, 'no_receipt') ? `No receipt: ${text(fd, 'no_receipt')}` : null].filter(Boolean).join(' · ') || null,
    receipt_path: text(fd, 'receipt_path'), submitted_by: user.id, status: 'Submitted',
  });
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/expenses');
  redirect(back(fd) + (back(fd).includes('?') ? '&' : '?') + 'sent=1');
}

export async function decideExpense(fd) {
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const { error } = await supabase.rpc('decide_expense', { p_id: text(fd, 'id'), p_decision: text(fd, 'decision'), p_note: text(fd, 'note') });
  if (error) await fail(error.message);
  revalidatePath('/expenses');
  redirect(back(fd));
}

export async function setBudget(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const amount = num(fd, 'amount');
  if (amount == null || amount < 0) await fail('Enter the monthly budget.');
  const { error } = await supabase.from('house_budgets').upsert({ home_id: text(fd, 'home'), month: text(fd, 'month') + '-01', amount, set_by: user.id });
  if (error) await fail('Only finance sets budgets: ' + error.message);
  revalidatePath('/expenses');
  redirect(back(fd));
}

export async function addTopup(fd) {
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const amount = num(fd, 'amount');
  if (!amount) await fail('Enter the amount added to the petty cash (negative to take cash out).');
  const { error } = await supabase.from('petty_cash_topups').insert({ home_id: text(fd, 'home'), given_on: new Date().toISOString().slice(0, 10), amount, note: text(fd, 'note'), given_by: user.id });
  if (error) await fail('Could not save: ' + error.message);
  revalidatePath('/expenses');
  redirect(back(fd));
}
