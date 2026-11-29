// One letter: edit the text (draft), preview the PDF, send it for e-signature or issue it, or cancel it.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate } from '@/lib/options';
import { LETTER_KINDS } from '@/lib/letters';
import { saveLetter, sendLetter, cancelLetter, startFromRequest } from '../actions';
import { plainError } from '@/lib/plain';

export const dynamic = 'force-dynamic';

export default async function Letter({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, user } = await requireUser(['admin', 'manager', 'staff']);
  const [{ data: l }, { data: canIssue }] = await Promise.all([
    supabase.from('staff_letters').select('*, person:profile_id(full_name), sign:sign_request_id(id, status)').eq('id', id).maybeSingle(),
    supabase.rpc('can_issue_letters'),
  ]);
  if (!l) return <main><p className="small"><Link href="/letters">← Letters</Link></p><p>Letter not found.</p></main>;
  const kind = LETTER_KINDS[l.kind];
  const mine = l.profile_id === user.id;
  const edit = canIssue && !mine && l.status === 'Draft';
  return (
    <main>
      <p className="small"><Link href="/letters">← Letters</Link></p>
      <h1>{kind?.icon} {l.title}</h1>
      {sp.ok && <p className="message ok">{sp.ok}</p>}
      {sp.error && <p className="message">{plainError(sp.error)}</p>}
      <p className="small muted">{kind?.label} · {l.person?.full_name} · {l.status}{l.sent_at ? ` ${fmtDate(String(l.sent_at).slice(0, 10))}` : ''}
        {l.sign && <> · Signature: <Link href={`/sign/${l.sign.id}`}>{l.sign.status === 'Completed' ? '✅ signed – open the signed copy' : `✍️ ${l.sign.status}`}</Link></>}</p>
      {l.requested_note && <p className="small">🙋 Request note: {l.requested_note}</p>}

      {canIssue && !mine && l.status === 'Requested' && (
        <form action={startFromRequest}><input type="hidden" name="id" value={l.id} /><button>Make the letter from the staff record</button></form>
      )}

      {edit ? (
        <section className="card">
          <form action={saveLetter}>
            <input type="hidden" name="id" value={l.id} />
            <label>Title<input name="title" defaultValue={l.title} maxLength={200} required /></label>
            <label>Text (a blank line starts a new paragraph; start a line with “- ” for a bullet)
              <textarea name="body" defaultValue={l.body} rows={22} style={{ width: '100%', fontFamily: 'inherit' }} /></label>
            <button className="secondary">Save changes</button> <a className="button secondary" href={`/letters/${l.id}/pdf`} target="_blank" rel="noreferrer">👁 Preview PDF</a>
          </form>
          <p className="small muted">Check anything in [square brackets] before sending.{kind?.charter ? ' The role charter for the position is added as Schedule A.' : ''}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <form action={sendLetter}><input type="hidden" name="id" value={l.id} />
              <button>{kind?.sign ? `✍️ Send to ${l.person?.full_name} for signature` : '📄 Issue the letter'}</button></form>
            <form action={cancelLetter}><input type="hidden" name="id" value={l.id} /><button className="secondary">Cancel letter</button></form>
          </div>
        </section>
      ) : (
        <section className="card">
          {l.status !== 'Requested' && <p><a className="button" href={`/letters/${l.id}/pdf`} target="_blank" rel="noreferrer">📄 Open the letter (PDF)</a></p>}
          {mine && l.sign && l.sign.status !== 'Completed' && <p><Link className="button" href={`/sign/${l.sign.id}`}>✍️ Read and sign</Link></p>}
          {l.status === 'Requested' && <p className="muted">HR has your request and will prepare your letter.</p>}
          {canIssue && !mine && l.status === 'Requested' && (
            <form action={cancelLetter}><input type="hidden" name="id" value={l.id} /><button className="secondary">Cancel request</button></form>
          )}
        </section>
      )}
    </main>
  );
}
