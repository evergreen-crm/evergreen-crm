// One invoice: lines (editable while it's a draft), send, payments, void, print.
import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fmtDate } from '@/lib/options';
import { canFinance, money, PAY_METHODS } from '@/lib/billing';
import { saveLine, invoiceAction, recordPayment } from '../actions';
import PrintButton from '@/app/components/PrintButton';

export const metadata = { title: 'Invoice · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function Invoice({ params }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canFinance(profile)) redirect('/');
  const [{ data: b }, { data: lines }, { data: pays }] = await Promise.all([
    supabase.from('billing_invoices').select('*, home:home_id(name, address), contract:contract_id(contract_no, rate, rate_unit, payment_days, notes)').eq('id', id).maybeSingle(),
    supabase.from('billing_lines').select('*').eq('invoice_id', id).order('sort'),
    supabase.from('billing_payments').select('*, by:recorded_by(full_name)').eq('invoice_id', id).order('paid_on'),
  ]);
  if (!b) notFound();
  const draft = b.status === 'Draft';
  const owed = Number(b.total) - Number(b.paid);

  return (
    <main>
      <p className="no-print small"><Link href="/billing#invoices">← Billing</Link></p>
      <div className="title-row"><h1>Invoice {b.invoice_no}</h1><span className={`badge ${b.status === 'Paid' ? '' : 'warn'}`}>{b.status}</span></div>

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div><strong>Evergreen Community Care</strong><div className="small muted">{b.home?.name}{b.home?.address ? ` · ${b.home.address}` : ''}</div></div>
          <div className="small" style={{ textAlign: 'right' }}>
            <div>Invoice <strong>{b.invoice_no}</strong></div>
            <div>Period: {fmtDate(b.period_start)} – {fmtDate(b.period_end)}</div>
            {b.issued_on && <div>Issued: {fmtDate(b.issued_on)}</div>}
            {b.due_on && <div>Due: <strong>{fmtDate(b.due_on)}</strong></div>}
          </div>
        </div>
        <p style={{ whiteSpace: 'pre-line', marginTop: 12 }}><span className="small muted">Bill to</span><br />{b.bill_to}</p>
        <table className="matrix" style={{ display: 'table', width: '100%' }}>
          <thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Rate</th><th style={{ textAlign: 'right' }}>Amount</th>{draft && <th className="no-print"></th>}</tr></thead>
          <tbody>
            {(lines ?? []).map((l) => draft ? (
              <tr key={l.id}>
                <td colSpan={6}>
                  <form action={saveLine} className="row" style={{ gap: 6, alignItems: 'center' }}>
                    <input type="hidden" name="invoice_id" value={b.id} /><input type="hidden" name="line_id" value={l.id} />
                    <input name="description" defaultValue={l.description} style={{ flex: 3, minWidth: 220 }} />
                    <input type="number" name="quantity" step="0.01" defaultValue={l.quantity} style={{ width: 80 }} />
                    <input name="unit" defaultValue={l.unit} style={{ width: 80 }} />
                    <input type="number" name="rate" step="0.01" defaultValue={l.rate} style={{ width: 100 }} />
                    <span style={{ width: 110, textAlign: 'right' }}>{money(l.amount)}</span>
                    <button className="secondary small">Save</button>
                    <button className="link small" name="remove" value="1">Remove</button>
                  </form>
                </td>
              </tr>
            ) : (
              <tr key={l.id}><td>{l.description}</td><td>{Number(l.quantity)}</td><td>{l.unit}</td><td>{money(l.rate)}</td><td style={{ textAlign: 'right' }}>{money(l.amount)}</td></tr>
            ))}
            {(lines ?? []).length === 0 && <tr><td colSpan={6} className="muted">No lines — nobody was in care on this contract in these dates. Add a line, or delete the draft.</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan={4}><strong>Total</strong></td><td style={{ textAlign: 'right' }}><strong>{money(b.total)}</strong></td>{draft && <td />}</tr>
            {Number(b.paid) > 0 && <tr><td colSpan={4}>Paid</td><td style={{ textAlign: 'right' }}>{money(b.paid)}</td>{draft && <td />}</tr>}
            {b.status !== 'Draft' && b.status !== 'Void' && <tr><td colSpan={4}><strong>Balance owing</strong></td><td style={{ textAlign: 'right' }}><strong>{money(owed)}</strong></td></tr>}
          </tfoot>
        </table>
        {b.notes && <p className="small">{b.notes}</p>}
        {b.contract?.notes && <p className="small muted no-print">Contract billing rules: {b.contract.notes}</p>}
      </section>

      {draft && (
        <section className="card no-print">
          <h2 style={{ marginTop: 0 }}>Draft — check, then send</h2>
          <details><summary className="small">+ Add a line (e.g. a credit, an extra service)</summary>
            <form action={saveLine} className="row" style={{ gap: 6 }}>
              <input type="hidden" name="invoice_id" value={b.id} />
              <input name="description" placeholder="Description" required style={{ flex: 3, minWidth: 220 }} />
              <input type="number" name="quantity" step="0.01" defaultValue="1" style={{ width: 80 }} />
              <input name="unit" defaultValue="item" style={{ width: 80 }} />
              <input type="number" name="rate" step="0.01" placeholder="Rate (negative for a credit)" style={{ width: 160 }} />
              <button className="secondary">Add</button>
            </form>
          </details>
          <details><summary className="small">Bill-to and notes</summary>
            <form action={invoiceAction} className="stack">
              <input type="hidden" name="invoice_id" value={b.id} /><input type="hidden" name="what" value="notes" />
              <label>Bill to<textarea name="bill_to" rows={3} defaultValue={b.bill_to ?? ''} /></label>
              <label>Notes on the invoice<input name="notes" defaultValue={b.notes ?? ''} placeholder="e.g. Please pay by EFT to …" /></label>
              <button className="secondary">Save</button>
            </form>
          </details>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <form action={invoiceAction}><input type="hidden" name="invoice_id" value={b.id} /><input type="hidden" name="what" value="send" /><button>✅ Mark as sent</button></form>
            <form action={invoiceAction}><input type="hidden" name="invoice_id" value={b.id} /><input type="hidden" name="what" value="delete" /><button className="secondary">Delete draft</button></form>
          </div>
          <p className="muted small">Marking it sent locks the lines and sets the due date ({b.contract?.payment_days ?? 30} days). Then print it or save it as PDF (browser Print) and send it to the funder.</p>
        </section>
      )}

      {!draft && b.status !== 'Void' && (
        <section className="card no-print">
          <h2 style={{ marginTop: 0 }}>Payments</h2>
          {(pays ?? []).length === 0 ? <p className="muted small">No payments yet.</p> : (
            <ul className="list compact small">{pays.map((p) => <li key={p.id}><span>{fmtDate(p.paid_on)} · {money(p.amount)} · {p.method}{p.reference ? ` · ${p.reference}` : ''} · {p.by?.full_name ?? '—'}</span></li>)}</ul>
          )}
          {owed > 0 && (
            <form action={recordPayment} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
              <input type="hidden" name="invoice_id" value={b.id} />
              <label>Received<input type="number" name="amount" step="0.01" min="0.01" defaultValue={owed.toFixed(2)} required /></label>
              <label>On<input type="date" name="paid_on" /></label>
              <label>How<select name="method">{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label>Reference<input name="reference" placeholder="Remittance / cheque no." /></label>
              <button>Record payment</button>
            </form>
          )}
          <details style={{ marginTop: 10 }}><summary className="small">Void this invoice</summary>
            <form action={invoiceAction} className="row" style={{ gap: 8 }}>
              <input type="hidden" name="invoice_id" value={b.id} /><input type="hidden" name="what" value="void" />
              <input name="reason" placeholder="Why (e.g. wrong rate — replaced by EVG-1005)" required style={{ flex: 1 }} />
              <button className="secondary">Void</button>
            </form>
          </details>
          <p className="small"><PrintButton /> Print it, or choose “Save as PDF”, to send to the funder.</p>
        </section>
      )}
    </main>
  );
}
