// One person's Impact Score for one month, plus their yearly score. Used on My score and on a person's page.
import Link from 'next/link';
import { CARDS, bandOf, yearlyScore, VISIBLE_ONLY_UNTIL, SRC_ICON, KIND_ICON, enoughItems, MIN_ITEMS } from '@/lib/impactScore';
import { fmtDate } from '@/lib/options';

const SRC = { auto: '🤖 Automatic', rated: '👤 Rated', mixed: '🤝 Half automatic, half rated' };
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

// row (optional): a month row; a care worker's month with fewer than 10 records shows the number without a band.
export function Band({ score, row }) {
  const b = bandOf(score);
  if (!b) return <span className="muted">⏳ not scored yet</span>;
  if (row && !enoughItems(row)) return <span className="badge" title={`Only ${row.items} records this month – at least ${MIN_ITEMS} are needed for a band`}>{Math.round(score)} · 📉 too few records to band</span>;
  return <span className={`badge ${b.tone === 'bad' ? 'bad' : ''}`}>{b.icon} {Math.round(score)} · {b.name}</span>;
}

// ▲ / ▼ / ▬ against the month before.
export function Trend({ now, before }) {
  if (now?.score == null || before?.score == null) return null;
  const d = Math.round(Number(now.score) - Number(before.score));
  if (Math.abs(d) < 1) return <span className="small muted" title="Same as last month"> ▬</span>;
  return <span className="small" title={`${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} from last month`} style={{ color: d > 0 ? '#2E5E4E' : '#b3261e' }}> {d > 0 ? '▲' : '▼'}{Math.abs(d)}</span>;
}

// The last 12 months as band symbols, oldest first.
export function Spark({ history }) {
  const ms = [...(history ?? [])].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  if (ms.length < 2) return null;
  return (
    <p className="small" aria-label="Last 12 months">
      {ms.map((m) => <span key={m.month} title={`${m.month.slice(0, 7)}: ${m.score == null ? '—' : Math.round(m.score)}`}>{!enoughItems(m) ? '▫️' : bandOf(m.score)?.icon ?? '▫️'} </span>)}
      <span className="muted"> ← last {ms.length} months</span>
    </p>
  );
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
  const sorted = [...(history ?? [])].sort((a, b) => a.month.localeCompare(b.month));
  const before = row ? sorted.filter((m) => m.month < row.month).pop() : null;
  return (
    <>
      <section className="card">
        <p className="small muted">Visible-only until {fmtDate(VISIBLE_ONLY_UNTIL)}: the score is for information and coaching. It does not change pay, badges or promotion yet (policy ECC-HR-PERF-2026-001).</p>
        <div className="row">
          <div><h2>This month</h2><p style={{ fontSize: '1.6em', margin: 0 }}><Band score={row?.score} row={row} /><Trend now={row} before={before} /></p>
            {row && <p className="small muted">Based on {row.items ?? 0} record(s){!enoughItems(row) ? ` – a care worker’s month needs at least ${MIN_ITEMS} to be put in a band` : ''}.</p>}
            {row && row.available < 100 && <p className="small muted">Provisional: {100 - row.available} of 100 points are not counted yet (waiting for the supervisor’s rating, or no records this month).</p>}</div>
          <div><h2>Yearly score</h2><p style={{ fontSize: '1.6em', margin: 0 }}><Band score={year?.score} /></p>
            {year && <p className="small muted">From {year.months} month(s); the last six count 1.5 times{year.bonus ? `; includes 🚀 +${year.bonus} improvement bonus` : ''}.</p>}</div>
        </div>
        <Spark history={history} />
        <p className="small muted">🌟 Outstanding 95+ · ✅ Strong 90–94 · 👍 Meets 80–89 · ⚠️ Needs improvement 70–79 · 🔴 Concern below 70 · ▫️ too few records</p>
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
                    <td>{SRC_ICON[pt.src]} {pt.label}</td><td>{pt.points}</td>
                    <td>{r.available ? `${r.earned} of ${r.available}` : <span className="muted">{pt.src === 'auto' ? 'no records yet – not counted' : 'waiting for rating'}</span>}
                      {pt.src !== 'rated' && r.n === 0 && <div className="small muted">✔️ nothing due this month</div>}
                      {pt.src !== 'rated' && r.auto != null && r.n !== 0 && <div className="small muted">records: {pct(r.auto)}{r.n != null ? ` of ${r.n}` : ''}</div>}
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
                    <td>{KIND_ICON[l.kind] ?? '•'} {l.kind}: {l.title}</td><td>{fmtDate(l.due)}</td><td className="small">{l.what}</td>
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
