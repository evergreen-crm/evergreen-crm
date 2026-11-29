// IMPACT SCORES: everyone this person can see (their house, program or the agency), with house scores.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { Band, Trend } from './ScoreView';
import { CARDS, monthStart, yearlyScore, prevMonth, enoughItems } from '@/lib/impactScore';
import { recalcNow } from './actions';
import { plainError } from '@/lib/plain';
import NotReady from '@/app/components/NotReady';

export const dynamic = 'force-dynamic';

export default async function Impact({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const month = sp.month ?? monthStart();
  const since = new Date(); since.setMonth(since.getMonth() - 12);
  const [{ data: rows, error }, { data: people }, { data: homes }] = await Promise.all([
    supabase.from('impact_scores').select('profile_id, month, card, score, available, earned, items').gte('month', since.toISOString().slice(0, 8) + '01').neq('profile_id', user.id),
    supabase.from('profiles').select('id, full_name, home_id'),
    supabase.from('homes').select('id, name'),
  ]);
  const name = Object.fromEntries((people ?? []).map((p) => [p.id, p]));
  const homeName = Object.fromEntries((homes ?? []).map((h) => [h.id, h.name]));
  const byPerson = {};
  for (const r of rows ?? []) (byPerson[r.profile_id] ??= []).push(r);
  const list = Object.entries(byPerson).map(([id, ms]) => ({ id, person: name[id], now: ms.find((m) => m.month === month), before: ms.find((m) => m.month === prevMonth(month)), year: yearlyScore(ms), card: ms[0].card }))
    .sort((a, b) => (a.now?.score ?? 999) - (b.now?.score ?? 999));
  const houses = {};
  for (const x of list) if (['frontline', 'team_leader'].includes(x.card) && x.now?.score != null && enoughItems(x.now)) (houses[x.person?.home_id ?? 'none'] ??= []).push(Number(x.now.score));
  const canRecalc = profile.role === 'admin' || levelOf(profile) >= 3 || groupOf(profile) === 'hr';
  const months = [0, 1, 2].map((i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return monthStart(d); });
  return (
    <main>
      <h1>📈 Impact scores</h1>
      <p className="muted">Monthly score out of 100 for the people you supervise (policy ECC-HR-PERF-2026-001). Lowest first, so the people who need support are at the top. Visible-only until May 29, 2027.</p>
      <p className="small muted">🌟 Outstanding 95+ · ✅ Strong 90–94 · 👍 Meets 80–89 · ⚠️ Needs improvement 70–79 · 🔴 Concern below 70 · 📉 too few records to band · ▲▼ change from last month · Rate your team by the 5th of each month.</p>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{plainError(sp.error)}</p>}
      {error && <NotReady what="The Impact Score" file="impact-score.sql" card={false} />}
      <p className="small">Month: {months.map((m) => (m === month ? <strong key={m}>{m.slice(0, 7)} </strong> : <Link key={m} href={`/impact?month=${m}`}>{m.slice(0, 7)} </Link>))} · <Link href="/my-score">My own score</Link></p>
      {Object.keys(houses).length > 0 && (
        <section className="card">
          <h2>🏠 House scores</h2>
          <table><thead><tr><th>House</th><th>Care staff</th><th>House score</th></tr></thead><tbody>
            {Object.entries(houses).map(([h, s]) => { const a = s.reduce((x, y) => x + y, 0) / s.length; return <tr key={h}><td>{homeName[h] ?? 'No house'}</td><td>{s.length}</td><td><Band score={a} /></td></tr>; })}
          </tbody></table>
        </section>
      )}
      <section className="card">
        <h2>People</h2>
        {list.length === 0 ? <p className="muted">No scores yet for the people you supervise.</p> : (
          <table><thead><tr><th>Name</th><th>Scorecard</th><th>This month</th><th>Yearly</th><th></th></tr></thead><tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td>{x.person?.full_name ?? '—'}<div className="small muted">{homeName[x.person?.home_id] ?? ''}</div></td>
                <td className="small">{CARDS[x.card]?.title}</td>
                <td><Band score={x.now?.score} row={x.now} /><Trend now={x.now} before={x.before} />
                  {x.now && <div className="small muted">{x.now.items ?? 0} records{x.now.available < 100 ? ` · 👤 ${100 - x.now.available} points not counted yet` : ''}</div>}</td>
                <td><Band score={x.year?.score} /></td>
                <td><Link href={`/impact/${x.id}?month=${month}`}>Open →</Link></td>
              </tr>
            ))}
          </tbody></table>
        )}
      </section>
      {canRecalc && (
        <form action={recalcNow} className="no-print"><input type="hidden" name="month" value={month} />
          <button className="secondary">↻ Recalculate {month.slice(0, 7)} now</button> <span className="small muted">Scores also update every night.</span></form>
      )}
    </main>
  );
}
