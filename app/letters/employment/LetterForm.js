'use client';
// Easy form: pick the person, tap what the letter is for (the right details tick themselves), confirm, issue.
import { useState } from 'react';

export default function LetterForm({ staff, purposes, info, action }) {
  const [purpose, setPurpose] = useState('general');
  const [hours, setHours] = useState(info.general.hours);
  const [pay, setPay] = useState(info.general.pay);
  const pick = (k) => { setPurpose(k); setHours(info[k].hours); setPay(info[k].pay); };
  return (
    <form action={action} className="card">
      <h2 style={{ marginTop: 0 }}>Make a letter</h2>
      <label><strong>1. Who is it for?</strong>
        <select name="profile_id" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {staff.map((p) => <option key={p.id} value={p.id} disabled={!p.ok}>{p.full_name}{p.job ? ` – ${p.job}` : ''}{p.home ? ` (${p.home})` : ''}{!p.ok ? ' – not yet 3 months' : ''}</option>)}
        </select>
      </label>
      <p style={{ margin: '14px 0 6px' }}><strong>2. What is it for?</strong></p>
      <input type="hidden" name="purpose" value={purpose} />
      <div className="lt-kinds">
        {Object.entries(purposes).map(([k, label]) => (
          <button type="button" key={k} className={`lt-kind${purpose === k ? ' on' : ''}`} onClick={() => pick(k)} aria-pressed={purpose === k}>
            <strong>{label}</strong><span>{info[k].hint}</span>
          </button>
        ))}
      </div>
      <p style={{ margin: '14px 0 6px' }}><strong>3. Check what it shows</strong></p>
      <label style={{ fontWeight: 400 }}><input type="checkbox" name="include_hours" checked={hours} onChange={(e) => setHours(e.target.checked)} /> Regular hours and hours actually worked</label>
      <label style={{ fontWeight: 400 }}><input type="checkbox" name="include_pay" checked={pay} onChange={(e) => setPay(e.target.checked)} /> Pay</label>
      <label style={{ fontWeight: 400, marginTop: 10 }}><input type="checkbox" name="consent" required /> The staff member asked for this letter and agreed to what it shows.</label>
      <button style={{ marginTop: 10 }}>📄 Issue the letter</button>
    </form>
  );
}
