'use client';
// Authenticator app: scan the QR code, enter the 6-digit code to confirm. Shows what is set up and lets you remove it.
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function MfaSetup() {
  const [factors, setFactors] = useState(null);
  const [enroll, setEnroll] = useState(null);   // { id, qr, secret }
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const supabase = createClient();
  const load = async () => { const { data } = await supabase.auth.mfa.listFactors(); setFactors(data?.all ?? []); };
  useEffect(() => { load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setBusy(true); setMsg(null);
    for (const f of (factors ?? []).filter((x) => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Phone ' + new Date().toISOString().slice(0, 10), issuer: 'Evergreen CRM' });
    setBusy(false);
    if (error) { setMsg('Could not start: ' + error.message); return; }
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function confirm(e) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code: code.trim() });
    setBusy(false);
    if (error) { setMsg('That code didn’t work — try the newest code in the app. ' + error.message); return; }
    setEnroll(null); setCode('');
    window.location.reload();
  }
  async function remove(id) {
    if (!window.confirm('Turn off two-step sign-in on this phone? If your job requires it, you will need to set it up again.')) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    setBusy(false);
    if (error) { setMsg('Could not remove it: ' + error.message); return; }
    window.location.reload();
  }

  if (!factors) return <p className="muted">Loading…</p>;
  const verified = factors.filter((f) => f.status === 'verified');
  if (enroll) return (
    <form onSubmit={confirm} className="stack">
      <p><strong>1.</strong> Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or Authy — free).</p>
      <p><strong>2.</strong> In the app, tap <strong>+</strong> and scan this code:</p>
      <img src={enroll.qr} alt="QR code to scan with the authenticator app" width={200} height={200} style={{ background: '#fff', padding: 8, borderRadius: 8 }} />
      <p className="small muted">Can’t scan? Type this key in the app instead: <code style={{ wordBreak: 'break-all' }}>{enroll.secret}</code></p>
      <p><strong>3.</strong> Enter the 6-digit code the app shows:</p>
      <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" style={{ fontSize: 24, letterSpacing: 6, maxWidth: 200 }} />
      {msg && <p className="message error">{msg}</p>}
      <button disabled={busy || code.length !== 6}>Turn on two-step sign-in</button>
    </form>
  );
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Authenticator app</h2>
      {verified.length === 0 ? <p>Not set up.</p> : (
        <ul className="list compact">{verified.map((f) => (
          <li key={f.id}><span>📱 {f.friendly_name ?? 'Authenticator'} · added {new Date(f.created_at).toLocaleDateString('en-CA')}</span>
            <button className="link small" disabled={busy} onClick={() => remove(f.id)}>Remove</button></li>
        ))}</ul>
      )}
      {msg && <p className="message error">{msg}</p>}
      {verified.length === 0 && <button onClick={start} disabled={busy}>{busy ? 'Starting…' : 'Set up the authenticator app'}</button>}
    </div>
  );
}
