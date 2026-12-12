// Funder billing and house expenses (supabase/billing-expenses.sql).
import { levelOf, groupOf } from '@/lib/levels';

export const canFinance = (p) => p?.role === 'admin' || levelOf(p) >= 6 || groupOf(p) === 'payroll';
export const RATE_UNITS = ['per day', 'per month (per person)', 'per month (house block)', 'per hour'];
export const PAY_METHODS = ['EFT / direct deposit', 'Cheque', 'Other'];
export const EXPENSE_CATEGORIES = ['Groceries', 'Household supplies', 'Youth activities and outings', 'Transportation and fuel',
  'Repairs and maintenance', 'Medical and pharmacy', 'Clothing and personal (youth)', 'Office and phone', 'Other'];
export const PAID_WITH = ['House petty cash', 'Company card', 'Staff paid (reimburse me)'];
export const PC_LIMIT = 250;
export const money = (n) => Number(n ?? 0).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });

// Money owed by funder, by how late it is (from the due date).
export function aging(invoices, today) {
  const buckets = ['Not due yet', '1–30 days late', '31–60 days late', '61–90 days late', 'Over 90 days late'];
  const rows = new Map();
  for (const b of invoices) {
    if (!['Sent', 'Partly paid'].includes(b.status)) continue;
    const owed = Number(b.total) - Number(b.paid);
    if (owed <= 0) continue;
    const late = b.due_on ? Math.round((Date.parse(today) - Date.parse(b.due_on)) / 864e5) : 0;
    const i = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
    const k = b.funder_code ?? '—';
    if (!rows.has(k)) rows.set(k, { funder: k, cells: [0, 0, 0, 0, 0], total: 0 });
    const r = rows.get(k); r.cells[i] += owed; r.total += owed;
  }
  return { buckets, rows: [...rows.values()] };
}
