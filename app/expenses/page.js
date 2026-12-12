// 🧾 House expenses: everyone sends house spending with a receipt photo; the PC (up to $250), the PM and
// directors approve; finance reimburses staff, sets monthly budgets and tops up petty cash.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { levelOf, groupOf } from '@/lib/levels';
import { canFinance, EXPENSE_CATEGORIES, PAID_WITH, PC_LIMIT, money } from '@/lib/billing';
import { decideExpense, setBudget, addTopup } from './actions';
import ExpenseForm from './ExpenseForm';

export const metadata = { title: 'House expenses · Evergreen' };
export const dynamic = 'force-dynamic';

const ST = { Submitted: 'warn', Approved: '', Rejected: 'bad', Reimbursed: '' };

export default async function Expenses({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month : today.slice(0, 7);
  const from = month + '-01';
  const to = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10);
  const fin = canFinance(profile);
  const lvl = levelOf(profile);
  const lead = fin || lvl >= 2 && !groupOf(profile);

  const [{ data: homesAll }, { data: mgr }] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('manager_homes').select('home_id').eq('profile_id', user.id),
  ]);
  // Houses whose money I can see (same rule as the database).
  const myHouses = (homesAll ?? []).filter((h) => fin || (lvl >= 4 && !groupOf(profile)) || (mgr ?? []).some((m) => m.home_id === h.id) || (lvl === 2 && !groupOf(profile) && h.id === profile.home_id));
  const home = myHouses.some((h) => h.id === sp.home) ? sp.home : myHouses[0]?.id ?? null;
  const submitHouses = myHouses.length ? myHouses : (homesAll ?? []).filter((h) => h.id === profile.home_id);

  const [{ data: mine }, houseQ, budgetQ, topQ, allPettyQ, owedQ] = await Promise.all([
    supabase.from('house_expenses').select('*, home:home_id(name)').eq('submitted_by', user.id).order('created_at', { ascending: false }).limit(20),
    home ? supabase.from('house_expenses').select('*, who:submitted_by(full_name), dec:decided_by(full_name)').eq('home_id', home).or(`status.eq.Submitted,and(spent_on.gte.${from},spent_on.lte.${to})`).order('spent_on', { ascending: false }).limit(300) : { data: [] },
    home ? supabase.from('house_budgets').select('amount').eq('home_id', home).eq('month', from).maybeSingle() : { data: null },
    home ? supabase.from('petty_cash_topups').select('amount').eq('home_id', home) : { data: [] },
    home ? supabase.from('house_expenses').select('amount, status').eq('home_id', home).eq('paid_with', 'House petty cash') : { data: [] },
    fin ? supabase.from('house_expenses').select('*, who:submitted_by(full_name), home:home_id(name)').eq('status', 'Approved').eq('paid_with', 'Staff paid (reimburse me)').order('spent_on') : { data: [] },
  ]);
  const house = houseQ.data ?? [];
  const toApprove = house.filter((e) => e.status === 'Submitted');
  const monthRows = house.filter((e) => e.spent_on >= from && e.spent_on <= to && e.status !== 'Rejected');
  const spent = monthRows.filter((e) => e.status !== 'Submitted').reduce((a, e) => a + Number(e.amount), 0);
  const pending = monthRows.filter((e) => e.status === 'Submitted').reduce((a, e) => a + Number(e.amount), 0);
  const budget = budgetQ.data ? Number(budgetQ.data.amount) : null;
  const byCat = EXPENSE_CATEGORIES.map((c) => [c, monthRows.filter((e) => e.category === c && e.status !== 'Submitted').reduce((a, e) => a + Number(e.amount), 0)]).filter(([, v]) => v > 0);
  const petty = (topQ.data ?? []).reduce((a, t) => a + Number(t.amount), 0) - (allPettyQ.data ?? []).filter((e) => e.status !== 'Rejected').reduce((a, e) => a + Number(e.amount), 0);
  const paths = [...mine ?? [], ...house, ...(owedQ.data ?? [])].map((e) => e.receipt_path).filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from('receipts').createSignedUrls([...new Set(paths)], 900) : { data: [] };
  const url = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  const canApprove = (e) => e.submitted_by !== user.id && (fin || (lvl >= 4 && !groupOf(profile)) || (mgr ?? []).some((m) => m.home_id === e.home_id) || (lvl === 2 && !groupOf(profile) && e.home_id === profile.home_id && Number(e.amount) <= PC_LIMIT));
  const prev = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7);
  const monthName = new Date(from + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const Receipt = ({ e }) => (e.receipt_path ? (url.get(e.receipt_path) ? <a href={url.get(e.receipt_path)} target="_blank" rel="noreferrer">🧾 receipt</a> : '🧾') : <span className="muted">no receipt</span>);
  const hq = (o = {}) => new URLSearchParams({ ...(home && { home }), month, ...o }).toString();

  return (
    <main>
      <h1>🧾 House expenses</h1>
      <p className="small no-print" style={{ marginTop: 0 }}><a href="/downloads">⬇ Excel download of expenses</a></p>
      {sp.sent && <p className="message ok">Sent — the Program Coordinator or Manager was told. You’ll get a message when it’s approved.</p>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Add an expense</h2>
        <p className="muted small">Take a photo of the receipt. Coordinators approve up to {money(PC_LIMIT)}; more goes to the Program Manager. If you paid with your own money, choose “Staff paid” and you’ll be reimbursed once it’s approved.</p>
        {submitHouses.length === 0 ? <p className="muted">You need a house on your profile to add house expenses.</p> : (
          <ExpenseForm homes={submitHouses} defaultHome={profile.home_id ?? home} categories={EXPENSE_CATEGORIES} paidWith={PAID_WITH} today={today} home={home} month={month} />
        )}
      </section>

      {(mine ?? []).length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>My expenses</h2>
          <ul className="list compact small">{mine.map((e) => (
            <li key={e.id}><span>{fmtDate(e.spent_on)} · <strong>{money(e.amount)}</strong> · {e.category}{e.vendor ? ` · ${e.vendor}` : ''} · {e.home?.name} · <Receipt e={e} />{e.decision_note ? ` · “${e.decision_note}”` : ''}</span><span className={`badge ${ST[e.status]}`}>{e.status}</span></li>
          ))}</ul>
        </section>
      )}

      {lead && home && (
        <>
          <div className="title-row" style={{ marginTop: 16 }}>
            <h2 style={{ margin: 0 }}>🏠 {myHouses.find((h) => h.id === home)?.name} · {monthName}</h2>
            <span className="small"><Link href={`/expenses?${hq({ month: prev })}`}>← {prev}</Link> · <Link href={`/expenses?${hq({ month: next })}`}>{next} →</Link></span>
          </div>
          {myHouses.length > 1 && (
            <form className="row small" method="get" style={{ gap: 8 }}>
              <select name="home" defaultValue={home}>{myHouses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
              <input type="hidden" name="month" value={month} /><button className="secondary">Show</button>
            </form>
          )}
          <div className="stats">
            <div className={`stat ${budget != null && spent > budget ? 'bad' : ''}`}><strong>{money(spent)}</strong><span>approved spending{budget != null ? ` of ${money(budget)} budget` : ''}</span></div>
            <div className={`stat ${pending ? 'warn' : ''}`}><strong>{money(pending)}</strong><span>waiting for approval</span></div>
            <div className={`stat ${petty < 0 ? 'bad' : ''}`}><strong>{money(petty)}</strong><span>petty cash should be in the box</span></div>
          </div>
          {budget != null && spent > budget && <p className="message">⚠ Over the monthly budget by {money(spent - budget)}.</p>}

          {toApprove.length > 0 && (
            <section className="card" style={{ borderLeft: '4px solid var(--amber)' }}>
              <h3 style={{ marginTop: 0 }}>To approve ({toApprove.length})</h3>
              <ul className="list">{toApprove.map((e) => (
                <li key={e.id} style={{ display: 'block' }}>
                  <p style={{ margin: 0 }}><strong>{money(e.amount)}</strong> · {e.category}{e.vendor ? ` · ${e.vendor}` : ''} · {fmtDate(e.spent_on)} · {e.who?.full_name} · {e.paid_with} · <Receipt e={e} /></p>
                  {e.description && <p className="small" style={{ margin: '2px 0' }}>{e.description}</p>}
                  {canApprove(e) ? (
                    <form action={decideExpense} className="row" style={{ gap: 6 }}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="home" value={home} /><input type="hidden" name="month" value={month} />
                      <input name="note" placeholder="Note (needed to reject)" maxLength={300} />
                      <button name="decision" value="Approved">✅ Approve</button>
                      <button name="decision" value="Rejected" className="secondary">Reject</button>
                    </form>
                  ) : <p className="small muted">{e.submitted_by === user.id ? 'Your own — someone else approves it.' : `Over ${money(PC_LIMIT)} — the Program Manager approves it.`}</p>}
                </li>
              ))}</ul>
            </section>
          )}

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Spending in {monthName}</h3>
            {byCat.length > 0 && <p className="small">{byCat.map(([c, v]) => `${c}: ${money(v)}`).join(' · ')}</p>}
            {monthRows.length === 0 ? <p className="muted small">Nothing this month.</p> : (
              <table className="wide">
                <thead><tr><th>Date</th><th>Amount</th><th>Category</th><th>Vendor</th><th>By</th><th>Paid with</th><th>Status</th><th></th></tr></thead>
                <tbody>{monthRows.map((e) => (
                  <tr key={e.id}><td>{fmtDate(e.spent_on)}</td><td>{money(e.amount)}</td><td className="small">{e.category}</td><td className="small">{e.vendor ?? ''}</td><td className="small">{e.who?.full_name}</td><td className="small">{e.paid_with}</td>
                    <td><span className={`badge ${ST[e.status]}`}>{e.status}</span>{e.dec ? <div className="small muted">{e.dec.full_name}</div> : null}</td><td className="small"><Receipt e={e} /></td></tr>
                ))}</tbody>
              </table>
            )}
            <div className="row" style={{ gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
              {fin && (
                <form action={setBudget} className="row small" style={{ gap: 6, alignItems: 'flex-end' }}>
                  <input type="hidden" name="home" value={home} /><input type="hidden" name="month" value={month} />
                  <label>Budget for {monthName}<input type="number" name="amount" step="1" min="0" defaultValue={budget ?? ''} style={{ width: 110 }} /></label>
                  <button className="secondary">Set</button>
                </form>
              )}
              {(fin || (lvl >= 3 && !groupOf(profile))) && (
                <form action={addTopup} className="row small" style={{ gap: 6, alignItems: 'flex-end' }}>
                  <input type="hidden" name="home" value={home} /><input type="hidden" name="month" value={month} />
                  <label>Petty cash added ($)<input type="number" name="amount" step="0.01" style={{ width: 110 }} /></label>
                  <input name="note" placeholder="Note" style={{ width: 140 }} />
                  <button className="secondary">Record</button>
                </form>
              )}
            </div>
            <p className="muted small">Petty cash in the box = all cash added minus every petty-cash expense (not rejected). Count the box monthly; a difference is a finding to follow up.</p>
          </section>
        </>
      )}

      {fin && (owedQ.data ?? []).length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>💵 Staff to reimburse</h2>
          <ul className="list">{owedQ.data.map((e) => (
            <li key={e.id}><span><strong>{e.who?.full_name}</strong> · {money(e.amount)} · {e.category} · {fmtDate(e.spent_on)} · {e.home?.name} · <Receipt e={e} /></span>
              <form action={decideExpense}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="Reimbursed" /><button className="secondary small">Mark reimbursed</button></form></li>
          ))}</ul>
          <p className="muted small">Total owed: {money(owedQ.data.reduce((a, e) => a + Number(e.amount), 0))}. Pay it with the next payroll or by e-transfer, then mark it reimbursed.</p>
        </section>
      )}
    </main>
  );
}
