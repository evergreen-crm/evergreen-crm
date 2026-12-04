'use client';
// Search + role tabs for the "Where do I go?" guide.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

export default function FindGuide({ guides, roles, mine }) {
  const [role, setRole] = useState(mine);
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = useMemo(() => guides.filter((g) => {
    if (role !== 'all' && !g.roles.includes(role)) return false;
    if (!words.length) return true;
    const hay = `${g.title} ${g.words} ${g.group} ${g.steps.map((s) => `${s.text} ${s.where}`).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }), [guides, role, q]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opened from Ask with #situation: show all roles and open that one.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id || !guides.some((g) => g.id === id)) return;
    setRole('all');
    setTimeout(() => { const el = document.getElementById(id); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); } }, 50);
  }, [guides]);
  const groups = [...new Set(list.map((g) => g.group))];
  const label = (k) => roles.find((r) => r.key === k)?.short ?? k;

  return (
    <>
      <div className="card no-print" style={{ position: 'sticky', top: 0, zIndex: 2 }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus
          placeholder="Search: new youth, sick, missing, offer letter, payroll…" aria-label="Search the guide" style={{ width: '100%', fontSize: '1.05rem' }} />
        <div className="tabs" style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {roles.map((r) => (
            <button key={r.key} type="button" className="secondary" aria-pressed={role === r.key} style={role === r.key ? { background: 'var(--green, #1f5f3a)', color: '#fff', fontWeight: 700 } : undefined} onClick={() => setRole(r.key)}>
              {r.label}{r.key === mine ? ' (me)' : ''}
            </button>
          ))}
          <button type="button" className="secondary" aria-pressed={role === 'all'} style={role === 'all' ? { background: 'var(--green, #1f5f3a)', color: '#fff', fontWeight: 700 } : undefined} onClick={() => setRole('all')}>All roles</button>
        </div>
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {list.length} situation{list.length === 1 ? '' : 's'} · <Link href={`/help/find?print=1${role !== 'all' ? `&role=${role}` : ''}`}>🖨 Printable version</Link>
        </p>
      </div>

      {list.length === 0 && <p className="muted">Nothing matches. Try another word, choose All roles, or ask on the <Link href="/help">Help</Link> page.</p>}

      {groups.map((grp) => (
        <section key={grp}>
          <h2>{grp}</h2>
          {list.filter((g) => g.group === grp).map((g) => (
            <details key={g.id} id={g.id} className="card" open={words.length > 0 || list.length <= 3}>
              <summary><strong>{g.icon} {g.title}</strong> <span className="muted small">· {g.roles.map(label).join(', ')}</span></summary>
              <ol style={{ margin: '8px 0 0' }}>
                {g.steps.map((s, i) => (
                  <li key={i} style={{ marginBottom: 4 }}>
                    {s.href ? <a href={s.href}>{s.text}</a> : s.text}
                    {s.where && <span className="muted small"> — {s.where}</span>}
                  </li>
                ))}
              </ol>
              {g.tip && <p className="small muted" style={{ margin: '6px 0 0' }}>💡 {g.tip}</p>}
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
