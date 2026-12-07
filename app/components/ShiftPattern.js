// A 2-week shift pattern grid (works on the server and in the browser).
import { DAYS, TEAMS, PATTERNS } from '@/lib/shiftPattern';

export default function ShiftPattern({ team, kind, compact = false, title = true }) {
  const p = PATTERNS[kind];
  if (!p) return null;
  if (!p.grid) return <p className="small muted" style={{ margin: '0 0 8px' }}>{p.note}</p>;
  const t = p.time ? { label: p.label, time: p.time, short: p.short } : (TEAMS[team] ?? (compact ? { label: 'Any team', time: '8-hour shift', short: '✓' } : null));
  if (!t) return null;
  const cell = { border: '1px solid var(--border, #ddd)', padding: compact ? '2px 4px' : '4px 6px', textAlign: 'center', fontSize: compact ? '0.75rem' : '0.85rem' };
  return (
    <div style={{ marginBottom: 12 }}>
      {title && <p style={{ margin: '0 0 4px' }}><strong>{p.time ? p.label : `${t.label} · ${p.label}`}</strong> <span className="small muted">({t.time})</span></p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="matrix" style={{ borderCollapse: 'collapse', width: '100%', maxWidth: 520, display: 'table' }}>
          <thead><tr><th style={cell}></th>{DAYS.map((d) => <th key={d} style={{ ...cell, background: d === 'Sat' || d === 'Sun' ? 'rgba(0,0,0,0.04)' : undefined }}>{d}</th>)}</tr></thead>
          <tbody>{p.grid.map((w, i) => (
            <tr key={i}><th style={cell}>Week {i + 1}</th>{w.map((on, j) => (
              <td key={j} style={{ ...cell, background: on ? 'rgba(46,125,50,0.15)' : undefined, fontWeight: on ? 600 : 400 }}>{on ? t.short : '—'}</td>))}</tr>))}
          </tbody>
        </table>
      </div>
      {!compact && <p className="small muted" style={{ margin: '4px 0 0' }}>{p.note} The pattern then repeats.</p>}
    </div>
  );
}
