// Public page: someone scans the QR code on an Evergreen employment letter (or types the code) to check it is
// genuine. No sign-in. Shows only what the letter itself says. supabase/letters-v2.sql (verify_letter)
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Verify a letter · Evergreen Community Care', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function VerifyLetter({ params }) {
  const { code } = await params;
  const clean = decodeURIComponent(code ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  const supabase = await createClient();
  const { data: v } = clean.length >= 8 ? await supabase.rpc('verify_letter', { p_code: clean }) : { data: null };
  return (
    <main className="verify">
      <div className="verify-head"><img src="/logo.png" alt="Evergreen Community Care" /></div>
      {!v ? (
        <div className="card verify-card bad">
          <h1>✕ Not recognised</h1>
          <p>No Evergreen letter has the code <strong>{clean || '—'}</strong>. Check the code on the letter, or contact Evergreen Community Care’s Human Resources Team.</p>
        </div>
      ) : v.valid ? (
        <div className="card verify-card ok">
          <h1>✓ Genuine letter</h1>
          <p>This employment letter was issued by the <strong>Human Resources Team, Evergreen Community Care Inc.</strong></p>
          <dl className="facts">
            <dt>Employee</dt><dd>{v.name}</dd>
            <dt>Position</dt><dd>{v.position}</dd>
            <dt>Issued</dt><dd>{v.issued}</dd>
            <dt>Code</dt><dd>{clean}</dd>
          </dl>
          <p className="small muted">The details above should match the letter you were given. For anything else, contact Evergreen’s Human Resources Team.</p>
        </div>
      ) : (
        <div className="card verify-card bad">
          <h1>✕ No longer valid</h1>
          <p>The letter with code <strong>{clean}</strong> was cancelled by Evergreen Community Care. Please ask the employee for a current letter.</p>
        </div>
      )}
      <p className="muted small" style={{ textAlign: 'center' }}>Evergreen Community Care Inc. · Supporting Growth. Building Futures.</p>
    </main>
  );
}
