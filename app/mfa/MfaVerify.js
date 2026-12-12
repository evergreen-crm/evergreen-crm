'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function MfaVerify() {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function verify(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const { data: f, error: e1 } = await supabase.auth.mfa.listFactors();
    const factor = f?.totp?.find((x) => x.status === 'verified');
    if (e1 || !factor) { setMsg('No authenticator found on your account. Ask the administrator.'); setBusy(false); return; }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) { setMsg('That code didn’t work. Check the time on your phone is automatic and try the newest code.'); setBusy(false); setCode(''); return; }
    window.location.href = '/';
  }
  async function signOut() { await createClient().auth.signOut(); window.location.href = '/login?signedout=1'; }
  return (
    <form onSubmit={verify} className="stack">
      <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code"
        placeholder="123456" aria-label="6-digit code" style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center' }} autoFocus />
      {msg && <p className="message error">{msg}</p>}
      <button disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
      <button type="button" className="link small" onClick={signOut}>Sign out</button>
    </form>
  );
}
