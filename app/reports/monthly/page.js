// 📄 Monthly funder reports: one line per youth / adult in care that month, with the report's status.
// Due by the 10th of the next month. Coordinators see their house; managers their houses; directors all.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO, bcDate } from '@/lib/options';
import { readMonth, shiftMonth, monthLabel, dueOn, inCareIn, monthStart } from '@/lib/monthlyReport';

export const metadata = { title: 'Monthly reports · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function MonthlyReports({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const m = readMonth(sp.m, today);
  const [{ data: people }, { data: reps }] = await Promise.all([
    supabase.from('residents').select('id, first_name, last_name, preferred_name, admission_date, discharge_date, program, funder, case_worker_name, homes(name, program)').order('first_name'),
    supabase.from('monthly_reports').select('resident_id, status, signed_at, sent_on, sent_to, signer:signed_by(full_name)').eq('month', monthStart(m)),
  ]);
  const list = (people ?? []).filter((r) => inCareIn(r, m)).map((r) => ({ ...r, rep: (reps ?? []).find((x) => x.resident_id === r.id) }))
    .sort((a, b) => (a.homes?.name ?? '').localeCompare(b.homes?.name ?? '') || a.first_name.localeCompare(b.first_name));
  const n = (s) => list.filter((r) => (r.rep?.status ?? 'Not started') === s).length;
  const late = today > dueOn(m);

  return (
    <main>
      <h1>📄 Monthly funder reports</h1>
      <p className="muted">One page per youth or adult each month for their social worker or CLBC facilitator. The numbers fill in from the daily records; the coordinator writes the summary, signs it, sends it and records that it was sent. Due by the 10th of the next month.</p>
      <div className="row no-print" style={{ alignItems: 'center', gap: 8 }}>
        <Link className="button secondary small" href={`?m=${shiftMonth(m, -1)}`}>← {monthLabel(shiftMonth(m, -1))}</Link>
        <strong>{monthLabel(m)}</strong>
        {shiftMonth(m, 1) <= today.slice(0, 7) && <Link className="button secondary small" href={`?m=${shiftMonth(m, 1)}`}>{monthLabel(shiftMonth(m, 1))} →</Link>}
      </div>
      <div className="stats">
        <div className={`stat ${late && n('Not started') ? 'bad' : ''}`}><strong>{n('Not started')}</strong><span>not started</span></div>
        <div className={`stat ${late && n('Draft') ? 'warn' : ''}`}><strong>{n('Draft')}</strong><span>draft</span></div>
        <div className="stat"><strong>{n('Signed')}</strong><span>signed, not sent</span></div>
        <div className="stat"><strong>{n('Sent')}</strong><span>sent</span></div>
      </div>
      <p className="small">Due {fmtDate(dueOn(m))}{late && list.some((r) => !['Signed', 'Sent'].includes(r.rep?.status)) ? ' — overdue' : ''}.</p>
      <section className="card">
        {list.length === 0 ? <p className="muted">Nobody in care that you can see for {monthLabel(m)}.</p> : (
          <table className="wide small">
            <thead><tr><th style={{ textAlign: 'left' }}>Person</th><th>House</th><th>Funder</th><th>Status</th><th style={{ textAlign: 'left' }}>Signed / sent</th></tr></thead>
            <tbody>{list.map((r) => {
              const st = r.rep?.status ?? 'Not started';
              return (
                <tr key={r.id}>
                  <td><Link href={`/residents/${r.id}/report?m=${m}`}>{r.preferred_name || r.first_name} {r.last_name}</Link></td>
                  <td>{r.homes?.name ?? '—'}</td><td>{r.program || r.homes?.program || r.funder || '—'}</td>
                  <td><span className={`badge ${st === 'Sent' || st === 'Signed' ? '' : late ? 'bad' : 'warn'}`}>{st}</span></td>
                  <td>{r.rep?.signed_at ? `${r.rep.signer?.full_name ?? '—'}, ${fmtDate(bcDate(r.rep.signed_at))}` : '—'}{r.rep?.sent_on ? ` · sent to ${r.rep.sent_to} ${fmtDate(r.rep.sent_on)}` : ''}</td>
                </tr>);
            })}</tbody>
          </table>
        )}
      </section>
    </main>
  );
}
