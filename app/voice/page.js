// 🗣️ My Voice – staff inbox. PCs see what residents sent to them; the Program Manager, directors and the
// Administrator also see messages sent "outside the house" and every "I don't feel safe". Nothing a resident
// sent can be edited or deleted. Also: each resident's My Voice card (QR code, PIN reset) and mood trends.
import Link from 'next/link';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { requireUser } from '@/lib/auth';
import { levelOf, groupOf } from '@/lib/levels';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';
import { siteOrigin } from '@/lib/signEmail';
import { KINDS, MOODS } from '@/lib/voice';
import PrintButton from '@/app/PrintButton';
import { replyVoice, makeVoiceLink, resetVoicePin } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Voice · Evergreen' };

const when = (ts) => new Date(ts).toLocaleString('en-CA', { timeZone: 'America/Vancouver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const nameOf = (r) => (r ? `${r.preferred_name || r.first_name} ${r.last_name?.[0] ?? ''}.` : '—');

export default async function VoiceInbox({ searchParams }) {
  const sp = (await searchParams) ?? {};
  const { supabase, profile } = await requireUser(['admin', 'manager', 'staff']);
  if (profile.role !== 'admin' && (levelOf(profile) < 2 || groupOf(profile))) redirect('/?error=' + encodeURIComponent('My Voice is for Program Coordinators, managers and directors.'));
  const show = ['open', 'all'].includes(sp.show) ? sp.show : 'open';
  const since = new Date(Date.now() - 14 * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });

  let q = supabase.from('voice_messages').select('id, ref, kind, send_to, body, audio_path, status, due_at, created_at, complaint_id, resident_id, residents(first_name, last_name, preferred_name), homes(name), voice_replies(body, by_title, created_at)')
    .order('created_at', { ascending: false }).limit(200);
  if (sp.m) q = q.eq('id', sp.m);
  else { if (show === 'open') q = q.eq('status', 'Open'); if (sp.r) q = q.eq('resident_id', sp.r); }
  const [{ data: msgs, error }, { data: residents }, { data: moods }] = await Promise.all([
    q,
    supabase.from('residents').select('id, first_name, last_name, preferred_name, home_id, homes(name)').neq('status', 'discharged').order('first_name'),
    supabase.from('voice_moods').select('resident_id, day, mood').gte('day', since).order('day'),
  ]);

  // Voice notes: a private 10-minute link, only for messages this person may already read.
  const admin = adminKey() ? createAdminClient() : null;
  const audio = {};
  if (admin) for (const m of msgs ?? []) if (m.audio_path) {
    const { data } = await admin.storage.from('voice-notes').createSignedUrl(m.audio_path, 600);
    if (data?.signedUrl) audio[m.id] = data.signedUrl;
  }

  // The resident card (QR code) for ?r=
  let card = null;
  if (sp.r && admin) {
    const { data: can } = await supabase.rpc('can_manage_workers', { rid: sp.r });
    const r = (residents ?? []).find((x) => x.id === sp.r);
    if (can && r) {
      const { data: a } = await admin.from('voice_access').select('token, pin_set_at, locked_until, last_used_at, created_at').eq('resident_id', sp.r).maybeSingle();
      const link = a ? `${await siteOrigin()}/f/voice/${a.token}` : null;
      card = { r, a, link, qr: link ? await QRCode.toDataURL(link, { margin: 1, width: 260 }) : null };
    }
  }

  const byRes = {};
  for (const m of moods ?? []) (byRes[m.resident_id] ??= []).push(m);
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' }));

  return (
    <main>
      <p className="small no-print"><Link href="/">← Home</Link></p>
      <h1>🗣️ My Voice</h1>
      <p className="small muted no-print">Messages from youth and adults in our homes. Reply within <strong>3 days</strong> (24 hours for 🆘). Late replies go to the Program Manager and a director. Messages marked 🔐 were sent to someone outside the house: house staff can’t see them.</p>
      {sp.ok && <p className="ok">{sp.ok}</p>}
      {(sp.error || error) && <p className="error">{sp.error ?? error.message}</p>}

      {card && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>🪪 My Voice card – {nameOf(card.r)}</h2>
          {!card.a ? (
            <form action={makeVoiceLink} className="no-print"><input type="hidden" name="resident_id" value={card.r.id} />
              <p>No card yet. Make one, then give it to the resident (print it, or let them scan the QR code with their phone or the house tablet).</p>
              <button>Make My Voice card</button></form>
          ) : (
            <>
              <div className="mv-card">
                <img src={card.qr} alt="QR code for My Voice" width={180} height={180} />
                <div>
                  <p style={{ fontSize: '1.2rem', margin: '0 0 6px' }}><strong>🗣️ My Voice – {card.r.preferred_name || card.r.first_name}</strong></p>
                  <p className="small" style={{ margin: 0 }}>Scan the code (or open the link) and enter <strong>your own 4-number PIN</strong>. Tell us how you are, say something, or press “I don’t feel safe”.</p>
                  <p className="small" style={{ wordBreak: 'break-all' }}>{card.link}</p>
                </div>
              </div>
              <p className="small muted no-print">PIN: {card.a.pin_set_at ? `set ${when(card.a.pin_set_at)}` : 'not chosen yet'}{card.a.locked_until && new Date(card.a.locked_until) > new Date() ? ' · 🔒 locked after wrong tries' : ''}{card.a.last_used_at ? ` · last opened ${when(card.a.last_used_at)}` : ''}</p>
              <div className="row no-print" style={{ gap: 8 }}>
                <PrintButton label="🖨 Print card" />
                <form action={resetVoicePin}><input type="hidden" name="resident_id" value={card.r.id} /><button className="secondary">Reset PIN</button></form>
                <form action={makeVoiceLink}><input type="hidden" name="resident_id" value={card.r.id} /><button className="secondary">New link (old card stops working)</button></form>
              </div>
            </>
          )}
        </section>
      )}

      <div className="no-print">
        <p className="small">
          <Link href="/voice?show=open">Open</Link> · <Link href="/voice?show=all">All</Link>
          {sp.r && <> · <Link href="/voice">All residents</Link></>}
        </p>
        {!msgs?.length ? <p className="muted">{show === 'open' ? 'No open messages. 🎉' : 'No messages yet.'}</p> : msgs.map((m) => {
          const late = m.status === 'Open' && new Date(m.due_at) < new Date();
          return (
            <article key={m.id} id={`m-${m.id}`} className="card" style={m.kind === 'unsafe' ? { borderLeft: '6px solid #c0392b' } : undefined}>
              <p className="small" style={{ marginTop: 0 }}>
                <strong>{KINDS[m.kind]?.icon} {KINDS[m.kind]?.label}</strong> · {nameOf(m.residents)} · {m.homes?.name ?? ''} · {when(m.created_at)} · ref. {m.ref}
                {m.send_to === 'outside' && <> · <span className="badge warn">🔐 Outside the house</span></>}
                {' '}<span className={`badge${m.status === 'Open' ? (late ? ' bad' : ' warn') : ''}`}>{late ? 'Late' : m.status}</span>
                {m.complaint_id && <> · <Link href="/complaints">In complaints register</Link></>}
              </p>
              {m.body && <p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p>}
              {m.audio_path && (audio[m.id] ? <audio controls src={audio[m.id]} style={{ maxWidth: '100%' }} /> : <p className="small muted">🎤 Voice note</p>)}
              {(m.voice_replies ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r, i) => (
                <div key={i} className="mv-reply"><strong>{r.by_title}</strong> <span className="small muted">{when(r.created_at)}</span><br /><span style={{ whiteSpace: 'pre-wrap' }}>{r.body}</span></div>
              ))}
              {m.status !== 'Closed' && (
                <form action={replyVoice} style={{ marginTop: 10 }}>
                  <input type="hidden" name="id" value={m.id} />
                  <label>Reply (the resident sees this; write in plain, kind words)<textarea name="body" rows={3} maxLength={3000} /></label>
                  <div className="row" style={{ gap: 8 }}>
                    <button>Send reply</button>
                    <button name="close" value="1" className="secondary">Reply and close</button>
                  </div>
                </form>
              )}
              <p className="small" style={{ marginBottom: 0 }}><Link href={`/voice?r=${m.resident_id}`}>This resident’s card and messages →</Link></p>
            </article>
          );
        })}

        <h2>😀 How residents felt (last 14 days)</h2>
        {!residents?.length ? <p className="muted">No residents.</p> : (
          <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>Resident</th>{days.map((d) => <th key={d} className="small" style={{ fontWeight: 400 }}>{d.slice(8)}</th>)}<th /></tr></thead>
            <tbody>{residents.map((r) => {
              const map = Object.fromEntries((byRes[r.id] ?? []).map((m) => [m.day, m.mood]));
              return (
                <tr key={r.id}>
                  <td className="small">{nameOf(r)}<br /><span className="muted">{r.homes?.name}</span></td>
                  {days.map((d) => <td key={d} title={map[d] ? MOODS[map[d]].label : 'No check-in'} style={{ textAlign: 'center' }}>{map[d] ? MOODS[map[d]].icon : <span className="muted">·</span>}</td>)}
                  <td className="small"><Link href={`/voice?r=${r.id}`}>Card →</Link></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
    </main>
  );
}
