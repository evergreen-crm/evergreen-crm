// Set up (or remove) the authenticator app for two-step sign-in, and say whether this is a shared house computer.
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { mfaRequired, MFA_DEADLINE } from '@/lib/mfa';
import { fmtDate } from '@/lib/options';
import MfaSetup from './MfaSetup';

export const metadata = { title: 'Two-step sign-in · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function MfaSetupPage() {
  const { user, profile, mfaPending, mfa } = await getCurrentUser();
  if (!user) redirect('/login');
  if (mfaPending) redirect('/mfa');
  const must = mfaRequired(profile);
  const on = mfa?.next === 'aal2';
  return (
    <main style={{ maxWidth: 640 }}>
      <h1>🔐 Two-step sign-in</h1>
      {on ? <p className="message ok">✅ Two-step sign-in is on. After the email or text code, you enter the code from your authenticator app.</p>
        : must ? <p className="message">Your job can see a lot of private information, so two-step sign-in is <strong>required</strong>{new Date().toISOString().slice(0, 10) < MFA_DEADLINE ? <> from <strong>{fmtDate(MFA_DEADLINE)}</strong>. Set it up now — it takes 2 minutes.</> : '. Set it up to keep using the CRM.'}</p>
        : <p className="muted">Optional for your job, but it protects your account if someone gets into your email. Once on, it is asked every time you sign in.</p>}
      <section className="card"><MfaSetup /></section>
      <p className="muted small">The portal also signs you out after 15 minutes without use on a computer, and 30 minutes on a phone or tablet.</p>
    </main>
  );
}
