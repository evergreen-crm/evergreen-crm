// 🔐 Report a privacy breach — any staff member. The privacy officers (admin and directors) are alerted at once.
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { fmtDate, todayISO } from '@/lib/options';
import { canPrivacy, INFO_TYPES } from '@/lib/privacy';
import { reportBreach } from '../actions';

export const metadata = { title: 'Report a privacy breach · Evergreen' };
export const dynamic = 'force-dynamic';

export default async function ReportBreach({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, user, profile } = await requireUser(['admin', 'manager', 'staff']);
  const today = todayISO();
  const [{ data: mine }, { data: homes }] = await Promise.all([
    supabase.from('privacy_breaches').select('id, found_on, what_happened, status, created_at').eq('reported_by', user.id).order('created_at', { ascending: false }).limit(20),
    supabase.from('homes').select('id, name').order('name'),
  ]);
  return (
    <main>
      <div className="title-row"><h1>🔐 Report a privacy breach</h1>{canPrivacy(profile) && <Link className="small" href="/privacy">Privacy dashboard →</Link>}</div>
      {sp.sent && <p className="message ok">Thank you — the report was sent. The privacy officer was alerted and will follow up. You did the right thing by reporting it.</p>}
      <section className="card">
        <p><strong>A privacy breach</strong> is when personal information is seen, sent, lost or stolen by someone who should not have it. Examples: an email with a youth’s report sent to the wrong person, a file left in a car or café, a lost phone with work email, a photo of a youth posted online, someone reading files they don’t need for their work.</p>
        <p className="small"><strong>Do this first:</strong> stop it getting worse — ask for the paper back, recall or ask the person to delete the email, lock the phone remotely, change the password. Then report it here straight away. Don’t try to investigate on your own, and don’t share the details with others.</p>
        <form action={reportBreach} className="stack">
          <label>What happened<textarea name="what_happened" rows={4} required placeholder="What information, whose (initials are fine), who could see it, how it happened" /></label>
          <div className="row">
            <label>When you found out<input type="date" name="found_on" defaultValue={today} max={today} /></label>
            <label>When it happened (if known)<input type="date" name="happened_on" max={today} /></label>
            <label>How many people’s information<input type="number" name="people_count" min="0" /></label>
          </div>
          <fieldset><legend className="small">What kind of information (tick all that apply)</legend>
            <div className="row" style={{ flexWrap: 'wrap', gap: '4px 16px' }}>{INFO_TYPES.map((t) => <label key={t} className="check small"><input type="checkbox" name="info_types" value={t} /> {t}</label>)}</div>
          </fieldset>
          <label>House<select name="home_id" defaultValue={profile.home_id ?? ''}><option value="">Office / not a house</option>{(homes ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
          <label className="check"><input type="checkbox" name="contained" /> I already stopped it getting worse</label>
          <label>What you did<input name="contained_how" placeholder="e.g. asked the person to delete the email and they confirmed" /></label>
          <button>🔐 Send report</button>
        </form>
      </section>
      {(mine ?? []).length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>My reports</h2>
          <ul className="list compact small">{mine.map((b) => <li key={b.id}><span>{fmtDate(b.found_on)} · {b.what_happened.slice(0, 90)}{b.what_happened.length > 90 ? '…' : ''}</span><span className="badge">{b.status}</span></li>)}</ul>
        </section>
      )}
    </main>
  );
}
