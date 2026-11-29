// One person's Impact Score for one month, plus their yearly score. Used on My score and on a person's page.
import Link from 'next/link';
import { CARDS, bandOf, yearlyScore, VISIBLE_ONLY_UNTIL } from '@/lib/impactScore';
import { fmtDate } from '@/lib/options';

const SRC = { auto: 'Automatic', rated: 'Rated', mixed: 'Half automatic, half rated' };
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

export function Band({ score }) {
  const b = bandOf(score);
  if (!b) return <span className="muted">not scored yet</span>;
  return <span className={`badge ${b.tone === 'bad' ? 'bad' : ''}`}>{Math.round(score)} · {b.name}</span>;
}

export function MonthPicker({ months, month, base }) {
  return (
    <p className="small no-print">Month:{' '}
      {months.map((m) => (m.month === month ? <strong key={m.month}>{m.month.slice(0, 7)} </strong>
        : <Link key={m.month} href={`${base}${base.includes('?') ? '&' : '?'}month=${m.month}`}>{m.month.slice(0, 7)} </Link>))}
    </p>
  );
}

export default function ScoreView({ row, history, excuse }) {
  const card = CARDS[row?.card];
  const year = yearlyScore(history ?? []);
  return (
    <>
      <section className="card">
        <p className="small muted">Visible-only until {fmtDate(VISIBLE_ONLY_UNTIL)}: the score is for information and coaching. It does not change pay, badges or promotion yet (policy ECC-HR-PERF-2026-001).</p>
        <div className="row">
          <div><h2>This month</h2><p style={{ fontSize: '1.6em', margin: 0 }}><Band score={row?.score} /></p>
            {row && row.available < 100 && <p className="small muted">Provisional: {100 - row.available} of 100 points are not counted yet (waiting for the supervisor’s rating, or no records this month).</p>}</div>
          <div><h2>Yearly score</h2><p style={{ fontSize: '1.6em', margin: 0 }}><Band score={year?.score} /></p>
            {year && <p className="small muted">From {year.months} month(s); the last six count 1.5 times{year.bonus ? `; includes +${year.bonus} improvement bonus` : ''}.</p>}</div>
        </div>
      </section>
      {card && row && (
        <section className="card">
          <h2>{card.title} scorecard</h2>
          <table>
            <thead><tr><th>Part</th><th>Points</th><th>Earned</th><th>How it’s measured</th><th>Source</th></tr></thead>
            <tbody>
              {card.parts.map((pt) => {
                const r = (row.parts ?? []).find((x) => x.key === pt.key) ?? {};
                return (
                  <tr key={pt.key}>
                    <td>{pt.label}</td><td>{pt.points}</td>
                    <td>{r.available ? `${r.earned} of ${r.available}` : <span className="muted">{pt.src === 'auto' ? 'no records yet – not counted' : 'waiting for rating'}</span>}
                      {pt.src !== 'rated' && r.auto != null && <div className="small muted">records: {pct(r.auto)}</div>}
                      {pt.src !== 'auto' && r.rating && <div className="small muted">rating {r.rating}/5</div>}</td>
                    <td className="small">{pt.how}</td><td className="small">{SRC[pt.src]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="small muted">Updated {fmtDate(String(row.computed_at).slice(0, 10))}. Rated by: {card.rater}.</p>
        </section>
      )}
      {row && (
        <section className="card">
          <h2>Why points were lost</h2>
          {(row.lost ?? []).length === 0 ? <p>✅ Nothing missed this month.</p> : (
            <table>
              <thead><tr><th>What</th><th>Due</th><th>What happened</th>{excuse && <th>Excuse (not their fault)</th>}</tr></thead>
              <tbody>
                {row.lost.map((l, i) => (
                  <tr key={i}>
                    <td>{l.kind}: {l.title}</td><td>{fmtDate(l.due)}</td><td className="small">{l.what}</td>
                    {excuse && <td>{l.id ? excuse(l) : <span className="small muted">—</span>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="small muted">Items due on a day you called in sick or were excused are not counted. If something here was not your fault, ask your supervisor to excuse it, or ask for a review within 14 days.</p>
        </section>
      )}
    </>
  );
}
