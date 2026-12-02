'use client';
// Careers page: job cards in a grid, with region tabs and filters (Dec 2, 2026).
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { TEAMS } from '@/lib/shiftPattern';

const PROGRAM = { MCFD: 'Children and youth', CLBC: 'Adults', Both: 'Children, youth and adults' };
const chip = (on) => ({ padding: '4px 12px', borderRadius: 999, fontSize: '0.85rem' });

export default function JobGrid({ jobs, regions, today }) {
  const [region, setRegion] = useState('All');
  const [program, setProgram] = useState('All');
  const [type, setType] = useState('All');
  const [team, setTeam] = useState('All');
  const [q, setQ] = useState('');
  const count = (r) => jobs.filter((j) => r === 'All' || j.region === r).length;
  const list = useMemo(() => jobs.filter((j) =>
    (region === 'All' || j.region === region) &&
    (program === 'All' || j.program === program || j.program === 'Both') &&
    (type === 'All' || j.employment_type === type || (j.employment_type === 'Full-time or part-time' && type !== 'Casual / relief')) &&
    (team === 'All' || j.shift_team === team || !j.shift_team || j.shift_team === 'Any') &&
    (!q.trim() || `${j.title} ${j.location ?? ''} ${j.job_id} ${j.summary ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  ), [jobs, region, program, type, team, q]);
  const days = (d) => Math.round((new Date(d + 'T12:00:00') - new Date(today + 'T12:00:00')) / 864e5);

  return (
    <>
      <div role="tablist" aria-label="Regions" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0' }}>
        {['All', ...regions].map((r) => (
          <button key={r} role="tab" aria-selected={region === r} type="button" className={region === r ? '' : 'secondary'} style={chip()} onClick={() => setRegion(r)}>
            {r === 'All' ? 'All regions' : r} ({count(r)})
          </button>))}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={{ flex: '2 1 200px' }}>Search<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job title, city or job number" /></label>
        <label style={{ flex: '1 1 140px' }}>Program<select value={program} onChange={(e) => setProgram(e.target.value)}><option value="All">All</option><option value="MCFD">Children and youth (MCFD)</option><option value="CLBC">Adults (CLBC)</option></select></label>
        <label style={{ flex: '1 1 140px' }}>Job type<select value={type} onChange={(e) => setType(e.target.value)}><option>All</option><option>Full-time</option><option>Part-time</option><option>Casual / relief</option></select></label>
        <label style={{ flex: '1 1 140px' }}>Shift team<select value={team} onChange={(e) => setTeam(e.target.value)}><option>All</option>{Object.keys(TEAMS).map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>

      <p className="small muted">{list.length} job{list.length === 1 ? '' : 's'}</p>
      {list.length === 0 ? <p className="card muted">No jobs match. Try another region or clear the filters.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
          {list.map((j) => {
            const isNew = j.published_at && days(j.published_at.slice(0, 10)) >= -7;
            const closing = j.closing_date ? days(j.closing_date) : null;
            const t = TEAMS[j.shift_team];
            return (
              <article key={j.job_id} className="card" style={{ margin: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                  {isNew && <span className="badge">New</span>}
                  {closing !== null && closing <= 7 && <span className="badge">Closes {closing <= 0 ? 'today' : `in ${closing} day${closing === 1 ? '' : 's'}`}</span>}
                  <span className="badge">{j.region}</span>
                </div>
                <h3 style={{ margin: '4px 0' }}><Link href={`/jobs/${j.job_id}`}>{j.title}</Link></h3>
                <p className="small muted" style={{ margin: '0 0 6px' }}>{j.job_id}{j.location ? ` · ${j.location}` : ''}</p>
                {j.wage && <p style={{ margin: '0 0 6px' }}><strong>{j.wage}</strong></p>}
                <p className="small" style={{ margin: '0 0 6px' }}>{PROGRAM[j.program]} · {j.employment_type}{j.hours_per_week ? ` · ${j.hours_per_week} h/week` : ''}</p>
                <p className="small" style={{ margin: '0 0 8px' }}>🕒 {j.employment_type === 'Casual / relief' ? 'Casual: pick up open 8-hour shifts when it suits you' : `${t ? `${t.label}, ${t.time}` : 'Day, evening or awake-night team'} · 8-hour shifts · every other weekend off`}</p>
                <p className="small" style={{ marginTop: 'auto' }}>{j.closing_date ? `Apply by ${j.closing_label}` : 'Open until filled'} · <Link href={`/jobs/${j.job_id}`}>See the job and apply →</Link></p>
              </article>);
          })}
        </div>)}
    </>
  );
}
