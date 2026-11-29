// ONE PERSON'S IMPACT SCORE: the month, the rated parts for the supervisor to fill in, and excusing a miss.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import ScoreView, { MonthPicker } from '../ScoreView';
import { CARDS, monthStart } from '@/lib/impactScore';
import { saveRatings, excuseItem } from '../actions';
import { plainError } from '@/lib/plain';

export const dynamic = 'force-dynamic';
const LABEL = { 5: '5 – excellent', 4: '4 – good', 3: '3 – acceptable', 2: '2 – below standard', 1: '1 – serious concern' };

export default async function PersonImpact({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireUser(['admin', 'manager', 'staff']);
  const [{ data: rows }, { data: person }, { data: can }] = await Promise.all([
    supabase.from('impact_scores').select('*').eq('profile_id', id).order('month', { ascending: false }).limit(13),
    supabase.from('profiles').select('full_name').eq('id', id).maybeSingle(),
    supabase.rpc('can_rate_impact', { target: id }),
  ]);
  const month = sp.month ?? rows?.[0]?.month ?? monthStart();
  const row = (rows ?? []).find((r) => r.month === month);
  const { data: ratings } = await supabase.from('impact_ratings').select('*').eq('profile_id', id).eq('month', month);
  const card = CARDS[row?.card];
  const rated = Object.fromEntries((ratings ?? []).map((r) => [r.part_key, r]));
  const excuse = can ? (l) => (
    <form action={excuseItem} className="row">
      <input type="hidden" name="profile_id" value={id} /><input type="hidden" name="month" value={month} /><input type="hidden" name="item" value={l.id} />
      <input name="reason" placeholder="Reason (e.g. CRM was down)" aria-label="Reason" /><button className="secondary">Excuse</button>
    </form>
  ) : null;
  return (
    <main>
      <p className="small"><Link href={`/impact?month=${month}`}>← Impact scores</Link></p>
      <h1>📈 {person?.full_name ?? 'Staff member'}</h1>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{plainError(sp.error)}</p>}
      {(rows ?? []).length > 1 && <MonthPicker months={rows} month={month} base={`/impact/${id}`} />}
      {!row && <section className="card"><p>No score yet for this month.</p></section>}
      {row && <ScoreView row={row} history={rows} excuse={excuse} />}
      {row && card && can && (
        <section className="card">
          <h2>Your rating for {month.slice(0, 7)}</h2>
          <p className="small muted">Rate from evidence: file spot-checks, feedback, observed shifts. A 1 or 2 needs a reason – the staff member sees it.</p>
          <form action={saveRatings}>
            <input type="hidden" name="profile_id" value={id} /><input type="hidden" name="month" value={month} /><input type="hidden" name="card" value={row.card} />
            {card.parts.filter((pt) => pt.src !== 'auto').map((pt) => (
              <div key={pt.key} className="row">
                <label>{pt.label} ({pt.src === 'mixed' ? `${pt.points / 2} rated points` : `${pt.points} points`})
                  <select name={`r_${pt.key}`} defaultValue={rated[pt.key]?.rating ?? ''}>
                    <option value="">— not rated yet —</option>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{LABEL[n]}</option>)}
                  </select>
                  <span className="small muted">{pt.how}</span>
                </label>
                <label>Evidence / reason<input name={`n_${pt.key}`} defaultValue={rated[pt.key]?.note ?? ''} maxLength={1000} /></label>
              </div>
            ))}
            <button>Save ratings</button>
          </form>
        </section>
      )}
      {(ratings ?? []).length > 0 && !can && (
        <section className="card"><h2>Supervisor’s notes</h2><ul>{ratings.filter((r) => r.note).map((r) => <li key={r.part_key}>{card?.parts.find((p) => p.key === r.part_key)?.label}: {r.rating}/5 – {r.note}</li>)}</ul></section>
      )}
    </main>
  );
}
