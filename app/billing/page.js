// 💰 Billing: contracts with MCFD and CLBC, monthly invoices built from nights in care, payments,
// money owed by each funder and how full each house is. Finance only (admin, CSO / CEO, Payroll).
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { canFinance, RATE_UNITS, money, aging } from '@/lib/billing';
import { saveContract, makeInvoice } from './actions';

export const metadata = { title: 'Billing · Evergreen' };
export const dynamic = 'force-dynamic';

const monthStart = (d) => d.slice(0, 8) + '01';
const monthEnd = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10);
const prevMonth = (d) => { const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 2, 1)); return x.toISOString().slice(0, 10); };

function ContractForm({ c, homes, funders }) {
  return (
    <form action={saveContract} className="stack">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="row">
        <label>Funder<select name="funder_code" defaultValue={c?.funder_code ?? ''} required><option value="" disabled>Choose…</option>{funders.map((f) => <option key={f.code} value={f.code}>{f.code} — {f.name}</option>)}</select></label>
        <label>House<select name="home_id" defaultValue={c?.home_id ?? ''} required><option value="" disabled>Choose…</option>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label>Contract number<input name="contract_no" defaultValue={c?.contract_no ?? ''} /></label>
      </div>
      <div className="row">
        <label>Service<input name="service_type" defaultValue={c?.service_type ?? ''} placeholder="e.g. Staffed residential" /></label>
        <label>Rate ($)<input type="number" name="rate" step="0.01" min="0" defaultValue={c?.rate ?? ''} required /></label>
        <label>Paid<select name="rate_unit" defaultValue={c?.rate_unit ?? 'per day'}>{RATE_UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>
      <div className="row">
        <label>Beds<input type="number" name="beds" min="0" max="50" defaultValue={c?.beds ?? ''} /></label>
        <label>Funded hours / week<input type="number" name="funded_hours_week" step="0.5" min="0" defaultValue={c?.funded_hours_week ?? ''} placeholder="per-hour contracts" /></label>
        <label>Payment terms (days)<input type="number" name="payment_days" min="0" max="180" defaultValue={c?.payment_days ?? 30} /></label>
      </div>
      <div className="row">
        <label>Start<input type="date" name="start_date" defaultValue={c?.start_date ?? ''} required /></label>
        <label>End<input type="date" name="end_date" defaultValue={c?.end_date ?? ''} /></label>
        <label>Start renewal by<input type="date" name="renewal_date" defaultValue={c?.renewal_date ?? ''} /></label>
      </div>
      <label>Notes<input name="notes" defaultValue={c?.notes ?? ''} placeholder="Billing rules from the contract (e.g. missing nights, hospital stays)" /></label>
      <button>{c ? 'Save contract' : 'Add contract'}</button>
    </form>
  );
}

export default async function Billing() {
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (!canFinance(profile)) redirect('/');
  const today = todayISO();
  const last = prevMonth(today);
  const [{ data: contracts, error }, { data: invoices }, { data: homes }, { data: funders }, { data: occ }] = await Promise.all([
    supabase.from('contracts').select('*, home:home_id(name)').order('start_date', { ascending: false }),
    supabase.from('billing_invoices').select('id, invoice_no, funder_code, contract_id, period_start, period_end, issued_on, due_on, status, total, paid, home:home_id(name)').order('period_start', { ascending: false }).order('invoice_no', { ascending: false }).limit(300),
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('funders').select('code, name').order('code'),
    supabase.rpc('billing_occupancy', { p_from: monthStart(today), p_to: monthEnd(today) }),
  ]);
  const { data: occLast } = await supabase.rpc('billing_occupancy', { p_from: last, p_to: monthEnd(last) });
  if (error && /relation|schema|column/i.test(error.message)) return <main><h1>💰 Billing</h1><p className="message">Billing is not set up yet (supabase/billing-expenses.sql).</p></main>;
  const inv = invoices ?? [];
  const ag = aging(inv, today);
  const owed = ag.rows.reduce((a, r) => a + r.total, 0);
  const late = ag.rows.reduce((a, r) => a + r.cells.slice(1).reduce((x, y) => x + y, 0), 0);
  const thisYear = today.slice(0, 4);
  const paidYear = inv.filter((b) => b.status !== 'Void' && (b.issued_on ?? '').startsWith(thisYear)).reduce((a, b) => a + Number(b.paid), 0);
  const active = (contracts ?? []).filter((c) => !c.end_date || c.end_date >= today);
  const needInvoice = active.filter((c) => !inv.some((b) => b.contract_id === c.id && b.status !== 'Void' && b.period_start <= monthEnd(last) && b.period_end >= last));
  const renewSoon = active.filter((c) => (c.renewal_date && c.renewal_date <= today) || (c.end_date && c.end_date <= new Date(Date.parse(today) + 180 * 864e5).toISOString().slice(0, 10)));
  const pct = (o) => (o.possible ? Math.round((o.nights / o.possible) * 100) : null);

  return (
    <main>
      <h1>💰 Billing</h1>
      <p className="muted">Contracts with MCFD and CLBC, monthly invoices built from nights in care (admission day counts, discharge day doesn’t), payments and money owed. Make each month’s invoices after the month ends.</p>
      <div className="stats">
        <div className={`stat ${late ? 'bad' : owed ? 'warn' : ''}`}><strong>{money(owed)}</strong><span>owed to us{late ? ` (${money(late)} late)` : ''}</span></div>
        <div className="stat"><strong>{money(paidYear)}</strong><span>received in {thisYear}</span></div>
        <div className={`stat ${needInvoice.length ? 'warn' : ''}`}><strong>{needInvoice.length}</strong><span>contracts not invoiced for {fmtDate(last).replace(/^\w+, /, '').replace(/ \d+,/, '')}</span></div>
        <div className="stat"><strong>{active.length}</strong><span>active contracts</span></div>
      </div>
      {renewSoon.length > 0 && <p className="message">⏰ Renewal due: {renewSoon.map((c) => `${c.funder_code} ${c.contract_no ?? ''} (${c.home?.name ?? ''})${c.end_date ? ` ends ${fmtDate(c.end_date)}` : ''}`).join(' · ')}. Start renewals 6 months before the end date.</p>}

      <section className="card" id="make">
        <h2 style={{ marginTop: 0 }}>🧾 Make an invoice</h2>
        {active.length === 0 ? <p className="muted">Add a contract first (below).</p> : (
          <form action={makeInvoice} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
            <label>Contract<select name="contract_id" required>{active.map((c) => <option key={c.id} value={c.id}>{c.funder_code} · {c.home?.name ?? ''}{c.contract_no ? ` · ${c.contract_no}` : ''} · ${Number(c.rate).toFixed(2)} {c.rate_unit}</option>)}</select></label>
            <label>From<input type="date" name="from" defaultValue={last} required /></label>
            <label>To<input type="date" name="to" defaultValue={monthEnd(last)} required /></label>
            <button>Make draft invoice</button>
          </form>
        )}
        <p className="muted small">The draft lists every youth or adult on the contract (or in its house) with their nights in care. Check it, edit lines if the contract says so (missing nights, hospital stays), then mark it sent.</p>
      </section>

      <section className="card" id="owed">
        <h2 style={{ marginTop: 0 }}>📬 Money owed by funder</h2>
        {ag.rows.length === 0 ? <p className="muted">Nothing owed.</p> : (
          <table className="matrix" style={{ display: 'table', width: '100%' }}>
            <thead><tr><th>Funder</th>{ag.buckets.map((b) => <th key={b} className="small">{b}</th>)}<th>Total</th></tr></thead>
            <tbody>{ag.rows.map((r) => <tr key={r.funder}><td><strong>{r.funder}</strong></td>{r.cells.map((c, i) => <td key={i} className={i > 1 && c ? 'bad-text' : ''}>{c ? money(c) : '—'}</td>)}<td><strong>{money(r.total)}</strong></td></tr>)}</tbody>
          </table>
        )}
      </section>

      <section className="card" id="invoices">
        <h2 style={{ marginTop: 0 }}>Invoices</h2>
        {inv.length === 0 ? <p className="muted">No invoices yet.</p> : (
          <table className="wide">
            <thead><tr><th>No.</th><th>Funder · house</th><th>Period</th><th>Status</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead>
            <tbody>{inv.map((b) => {
              const isLate = ['Sent', 'Partly paid'].includes(b.status) && b.due_on && b.due_on < today;
              return (
                <tr key={b.id}><td><Link href={`/billing/${b.id}`}>{b.invoice_no}</Link></td><td>{b.funder_code} · {b.home?.name ?? ''}</td>
                  <td className="small">{fmtDate(b.period_start)} – {fmtDate(b.period_end)}</td>
                  <td><span className={`badge ${b.status === 'Paid' ? '' : isLate ? 'bad' : b.status === 'Void' ? '' : 'warn'}`}>{isLate ? 'Late' : b.status}</span></td>
                  <td>{money(b.total)}</td><td>{money(b.paid)}</td><td className="small">{b.due_on ? fmtDate(b.due_on) : '—'}</td></tr>
              );
            })}</tbody>
          </table>
        )}
      </section>

      <section className="card" id="occupancy">
        <h2 style={{ marginTop: 0 }}>🛏 How full each house is</h2>
        <table className="matrix" style={{ display: 'table', width: '100%' }}>
          <thead><tr><th>House</th><th>Beds</th><th>Last month</th><th>This month so far</th></tr></thead>
          <tbody>{(occ ?? []).map((o) => { const l = (occLast ?? []).find((x) => x.home_id === o.home_id); return (
            <tr key={o.home_id}><td>{o.home_name}</td><td>{o.beds ?? <span className="muted small">set capacity</span>}</td>
              <td>{l && pct(l) != null ? `${pct(l)}% (${l.nights} of ${l.possible} nights)` : '—'}</td>
              <td>{pct(o) != null ? `${pct(o)}% (${o.nights} of ${o.possible} nights)` : '—'}</td></tr>); })}</tbody>
        </table>
        <p className="muted small">Beds come from the house capacity, or from the contracts. An empty bed is money the contract may not pay — keep referrals moving.</p>
      </section>

      <section className="card" id="contracts">
        <h2 style={{ marginTop: 0 }}>📄 Contracts</h2>
        {(contracts ?? []).length === 0 ? <p className="muted">No contracts yet.</p> : (
          <ul className="list">{(contracts ?? []).map((c) => (
            <li key={c.id} style={{ display: 'block' }}>
              <p style={{ margin: 0 }}><strong>{c.funder_code}</strong> · {c.home?.name ?? ''}{c.contract_no ? ` · ${c.contract_no}` : ''} · <strong>${Number(c.rate).toFixed(2)} {c.rate_unit}</strong>{c.beds ? ` · ${c.beds} beds` : ''}
                {c.end_date && c.end_date < today && <> <span className="badge">Ended</span></>}</p>
              <p className="small muted" style={{ margin: '2px 0' }}>{c.service_type ?? ''}{c.start_date ? ` · from ${fmtDate(c.start_date)}` : ''}{c.end_date ? ` to ${fmtDate(c.end_date)}` : ''} · paid within {c.payment_days ?? 30} days{c.notes ? ` · ${c.notes}` : ''}</p>
              <details><summary className="small">Edit</summary><ContractForm c={c} homes={homes ?? []} funders={funders ?? []} /></details>
            </li>
          ))}</ul>
        )}
        <details style={{ marginTop: 10 }}><summary><strong>+ Add a contract</strong></summary><ContractForm homes={homes ?? []} funders={funders ?? []} /></details>
      </section>
    </main>
  );
}
