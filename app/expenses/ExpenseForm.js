'use client';
// Add a house expense. The receipt photo is made smaller and uploaded to private storage first
// (receipts/<house>/<id>.jpg), then the form is sent with its path.
import { useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/compressImage';
import { submitExpense } from './actions';

export default function ExpenseForm({ homes, defaultHome, categories, paidWith, today, home, month }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [noReceipt, setNoReceipt] = useState(false);

  async function onSubmit(e) {
    const form = e.currentTarget;
    if (form.dataset.ready === '1') return;            // second pass: receipt uploaded, let the server action run
    const file = form.receipt?.files?.[0];
    if (!file && noReceipt) return;                     // nothing to upload: send straight away (a submit inside a submit is dropped)
    e.preventDefault();
    setErr(null);
    if (!file) { setErr('Add a photo of the receipt, or tick "No receipt".'); return; }
    setBusy(true);
    try {
      if (file) {
        let up = file;
        if (/^image\//.test(file.type)) { const r = await compressImage(file); if (r.saved > 0) up = r.file; }
        const ext = (up.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `${form.home_id.value}/${crypto.randomUUID()}.${ext}`;
        const { error } = await createClient().storage.from('receipts').upload(path, up, { contentType: up.type || 'application/octet-stream' });
        if (error) throw new Error('The receipt could not be uploaded: ' + error.message);
        form.receipt_path.value = path;
      }
      form.dataset.ready = '1';
      form.requestSubmit();
      form.dataset.ready = '';
      setBusy(false);
    } catch (x) { setErr(x.message); setBusy(false); }
  }

  return (
    <form ref={ref} action={submitExpense} onSubmit={onSubmit} className="stack">
      <input type="hidden" name="receipt_path" />
      {home && <input type="hidden" name="home" value={home} />}{month && <input type="hidden" name="month" value={month} />}
      <div className="row">
        <label>House<select name="home_id" defaultValue={defaultHome ?? ''} required>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label>Date<input type="date" name="spent_on" defaultValue={today} max={today} required /></label>
        <label>Amount ($)<input type="number" name="amount" step="0.01" min="0.01" required inputMode="decimal" /></label>
      </div>
      <div className="row">
        <label>Category<select name="category" required>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Store / vendor<input name="vendor" maxLength={120} /></label>
        <label>Paid with<select name="paid_with" required>{paidWith.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <label>What it was for<input name="description" maxLength={300} placeholder="e.g. groceries for the week; movie outing with 2 youth" /></label>
      <label>Receipt photo<input type="file" name="receipt" accept="image/*,application/pdf" capture="environment" disabled={noReceipt} /></label>
      <label className="check small"><input type="checkbox" checked={noReceipt} onChange={(e) => setNoReceipt(e.target.checked)} /> No receipt</label>
      {noReceipt && <label>Why there is no receipt<input name="no_receipt" required placeholder="e.g. lost; vendor gave none" /></label>}
      {err && <p className="message error">{err}</p>}
      <button disabled={busy}>{busy ? 'Uploading…' : '🧾 Send for approval'}</button>
    </form>
  );
}
