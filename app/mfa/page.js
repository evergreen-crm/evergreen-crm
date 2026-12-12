// Second step of signing in: the 6-digit code from the authenticator app.
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import MfaVerify from './MfaVerify';

export const metadata = { title: 'Authenticator code · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function MfaPage() {
  const { user, mfaPending } = await getCurrentUser();
  if (!user) redirect('/login');
  if (!mfaPending) redirect('/');
  return (
    <main style={{ maxWidth: 420, margin: '40px auto' }}>
      <h1>🔐 Authenticator code</h1>
      <p>Open the authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Authy…) and enter the 6-digit code for <strong>Evergreen</strong>.</p>
      <MfaVerify />
      <p className="muted small" style={{ marginTop: 20 }}>New phone or lost it? Ask the administrator to reset your authenticator — then you set it up again after signing in.</p>
    </main>
  );
}
