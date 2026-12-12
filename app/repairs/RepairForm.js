'use client';
// Report a repair. The photo is made smaller and uploaded to private storage (repairs/<house>/…) first.
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/compressImage';
import { reportRepair } from './actions';

export const URGENCY = ['Safety — fix today', 'This week', 'When possible'];

export default function RepairForm({ homes, defaultHome }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function onSubmit(e) {
    const form = e.currentTarget;
    if (form.dataset.ready === '1') return;
    const file = form.photo?.files?.[0];
    // No photo: let the form send straight away (a second submit inside this one would be dropped by the browser).
    if (!file) return;
    e.preventDefault(); setErr(null);
    setBusy(true);
    try {
      {
        let up = file;
        if (/^image\//.test(file.type)) { const r = await compressImage(file); if (r.saved > 0) up = r.file; }
        const path = `${form.home_id.value}/${crypto.randomUUID()}.${(up.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        const { error } = await createClient().storage.from('repairs').upload(path, up, { contentType: up.type || 'image/jpeg' });
        if (error) throw new Error('The photo could not be uploaded: ' + error.message);
        form.photo_path.value = path;
      }
      form.dataset.ready = '1';
      form.requestSubmit();
      form.dataset.ready = '';
      setBusy(false);
    } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <form action={reportRepair} onSubmit={onSubmit} className="stack">
      <input type="hidden" name="photo_path" />
      <div className="row">
        <label>House<select name="home_id" defaultValue={defaultHome ?? ''} required>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label>Where in the house<input name="location" maxLength={120} placeholder="e.g. upstairs bathroom, back door" /></label>
      </div>
      <label>What needs fixing<input name="title" required maxLength={160} placeholder="e.g. back door lock doesn’t latch" /></label>
      <label>Details<textarea name="details" rows={2} placeholder="What happened, since when, anything done for now" /></label>
      <fieldset className="row" style={{ gap: 16 }}>
        <legend className="small">How urgent</legend>
        {URGENCY.map((u, i) => <label key={u} className="check"><input type="radio" name="urgency" value={u} defaultChecked={i === 1} required /> {u}</label>)}
      </fieldset>
      <p className="muted small" style={{ margin: 0 }}>Safety = locks, doors, windows, smoke / CO alarms, fire equipment, water leaks, electrical, anything that could hurt someone. Make it safe right away and tell the person on shift.</p>
      <label>Photo<input type="file" name="photo" accept="image/*" capture="environment" /></label>
      {err && <p className="message error">{err}</p>}
      <button disabled={busy}>{busy ? 'Sending…' : '🔧 Report the repair'}</button>
    </form>
  );
}
