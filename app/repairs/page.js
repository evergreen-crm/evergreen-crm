// 🔧 Repairs: anyone reports a repair with a photo; it becomes an action item for the house's Program Coordinator
// with a due date from the urgency. Open repairs, done repairs and what they cost, per house.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { levelOf } from '@/lib/levels';
import { money } from '@/lib/billing';
import RepairForm from './RepairForm';
import { setRepairCost } from './actions';

export const metadata = { title: 'Repairs · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function Repairs({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const lvl = levelOf(profile);
  const today = todayISO();
  const year = today.slice(0, 4);
  const [{ data: homes }, { data: items, error }] = await Promise.all([
    supabase.from('homes').select('id, name').order('name'),
    supabase.from('action_items').select('id, title, details, home_id, owner_id, due_date, status, severity, location, photo_path, cost, vendor, created_at, closed_at, created_by, owner:owner_id(full_name), reporter:created_by(full_name)')
      .like('source_key', 'repair:%').order('created_at', { ascending: false }).limit(300),
  ]);
  if (error && /column|relation/i.test(error.message)) return <main><h1>🔧 Repairs</h1><p className="message">Repairs are not set up yet (supabase/repairs.sql).</p></main>;
  const reportHomes = lvl >= 2 || profile.role === 'admin' ? (homes ?? []) : (homes ?? []).filter((h) => h.id === profile.home_id);
  const list = items ?? [];
  const done = (s) => s === 'Closed' || s === 'Dismissed' || s === 'Approved';
  const open = list.filter((r) => !done(r.status));
  const fixed = list.filter((r) => done(r.status));
  const paths = list.map((r) => r.photo_path).filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from('repairs').createSignedUrls(paths, 900) : { data: [] };
  const url = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  const hName = (id) => (homes ?? []).find((h) => h.id === id)?.name ?? '';
  const canCost = (r) => r.owner_id === user.id || lvl >= 3 || profile.role === 'admin';
  const yearCost = (homes ?? []).map((h) => [h.name, list.filter((r) => r.home_id === h.id && r.cost != null && (r.closed_at ?? r.created_at).startsWith(year)).reduce((a, r) => a + Number(r.cost), 0)]).filter(([, v]) => v > 0);

  const Row = ({ r }) => {
    const late = !done(r.status) && r.due_date && r.due_date < today;
    return (
      <li style={{ display: 'block' }}>
        <p style={{ margin: 0 }}>{r.severity === 'red' && !done(r.status) ? '🔴 ' : ''}<Link href={`/action-items/${r.id}`}><strong>{r.title}</strong></Link>
          {' '}<span className={`badge ${done(r.status) ? '' : late ? 'bad' : 'warn'}`}>{late ? 'Overdue' : r.status}</span></p>
        <p className="small muted" style={{ margin: '2px 0' }}>{hName(r.home_id)}{r.location ? ` · ${r.location}` : ''} · reported {fmtDate(r.created_at.slice(0, 10))} by {r.reporter?.full_name ?? '—'} · arranging: {r.owner?.full_name ?? '—'}{!done(r.status) && r.due_date ? ` · fix by ${fmtDate(r.due_date)}` : ''}
          {r.photo_path && url.get(r.photo_path) && <> · <a href={url.get(r.photo_path)} target="_blank" rel="noreferrer">📷 photo</a></>}
          {r.cost != null && ` · cost ${money(r.cost)}${r.vendor ? ` (${r.vendor})` : ''}`}</p>
        {r.details && <p className="small" style={{ margin: '2px 0' }}>{r.details}</p>}
        {canCost(r) && (done(r.status) || r.status === 'Evidence submitted') && r.cost == null && (
          <form action={setRepairCost} className="row small" style={{ gap: 6 }}>
            <input type="hidden" name="id" value={r.id} />
            <input type="number" name="cost" step="0.01" min="0" placeholder="Cost $" style={{ width: 100 }} required />
            <input name="vendor" placeholder="Who fixed it" style={{ width: 160 }} />
            <button className="secondary small">Save cost</button>
          </form>
        )}
      </li>
    );
  };

  return (
    <main>
      <h1>🔧 Repairs</h1>
      {sp.sent && <p className="message ok">Reported — the Program Coordinator was told. You can follow it below.</p>}
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Report a repair</h2>
        {reportHomes.length === 0 ? <p className="muted">You need a house on your profile to report repairs.</p> : <RepairForm homes={reportHomes} defaultHome={profile.home_id ?? reportHomes[0]?.id} />}
      </section>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Open repairs ({open.length})</h2>
        {open.length === 0 ? <p className="muted">Nothing waiting.</p> : <ul className="list">{open.map((r) => <Row key={r.id} r={r} />)}</ul>}
        <p className="muted small">The person arranging it updates it on its page (open it) and closes it when it’s fixed, then enters the cost here.</p>
      </section>
      {fixed.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Done</h2>
          {yearCost.length > 0 && <p className="small">Repairs paid in {year}: {yearCost.map(([n, v]) => `${n} ${money(v)}`).join(' · ')}</p>}
          <ul className="list">{fixed.slice(0, 50).map((r) => <Row key={r.id} r={r} />)}</ul>
        </section>
      )}
    </main>
  );
}
