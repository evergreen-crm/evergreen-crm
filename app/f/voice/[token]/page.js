// 🗣️ My Voice – the youth's (MCFD) or adult's (CLBC) own page. Opened with their personal link or QR code and a
// 4-digit PIN they choose. Big buttons, plain words. supabase/my-voice.sql, lib/voice.js.
import Link from 'next/link';
import { loadVoice, hasSession, KINDS, MOODS } from '@/lib/voice';
import { setPin, enterPin, signOut, saveMood, sendMessage } from '../actions';
import Recorder from './Recorder';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Voice · Evergreen', robots: { index: false, follow: false } };

const HELP_YOUTH = [
  ['Emergency', '911'],
  ['Representative for Children and Youth (RCY)', '1-800-476-3933'],
  ['Helpline for Children', '310-1234'],
  ['Kids Help Phone (call or text)', '1-800-668-6868 · text 686868'],
];
const HELP_ADULT = [
  ['Emergency', '911'],
  ['Ombudsperson of B.C.', '1-800-567-3247'],
  ['VictimLinkBC (help any time)', '1-800-563-0808'],
  ['CLBC (Community Living BC)', '1-877-660-2522'],
];

const RIGHTS_YOUTH = [
  'To be safe, cared for and treated with respect.',
  'To have healthy food, clothes and a clean place to live.',
  'To know about your plan and to say what you think about it.',
  'To be listened to when decisions are made about you.',
  'To have privacy.',
  'To see or talk to your family and people who matter to you, unless a court or your social worker says it isn’t safe.',
  'To your culture, language, traditions and beliefs, including your Indigenous identity.',
  'To go to school and get help to learn.',
  'To see a doctor or dentist when you need one.',
  'Never to be hit or hurt as punishment.',
  'To make a complaint, and not get in trouble for it.',
  'To talk in private with your social worker, a lawyer, the Representative for Children and Youth or the Ombudsperson.',
];
const RIGHTS_ADULT = [
  ['🛡️', 'I have the right to be safe.'],
  ['🤝', 'I have the right to be treated with respect.'],
  ['🙋', 'I can make my own choices, and get help to make them.'],
  ['🚪', 'I have the right to privacy.'],
  ['👨‍👩‍👧', 'I can see my family and friends.'],
  ['✋', 'I can say no.'],
  ['🎯', 'I help make my plan.'],
  ['📣', 'I can complain, and I won’t get in trouble.'],
  ['📞', 'I can get help from someone outside the house.'],
];

function Shell({ children, adult }) {
  return (
    <main className={`if-page mv${adult ? ' mv-easy' : ''}`}>
      <div className="if-head"><img src="/logo.png" alt="Evergreen Community Care" /></div>
      {children}
      <p className="muted small if-foot">Evergreen Community Care Inc. · Supporting Growth. Building Futures.</p>
    </main>
  );
}
const Note = ({ sp }) => (sp.ok ? <p className="ok">{sp.ok}</p> : sp.e ? <p className="error">{sp.e}</p> : null);
const Help = ({ adult }) => (
  <div className="card mv-help">
    <h3 style={{ marginTop: 0 }}>📞 People outside the house who can help</h3>
    <ul>{(adult ? HELP_ADULT : HELP_YOUTH).map(([who, num]) => <li key={who}><strong>{who}:</strong> <a href={`tel:${num.split(' ')[0].replace(/[^\d]/g, '')}`}>{num}</a></li>)}</ul>
  </div>
);

export default async function MyVoice({ params, searchParams }) {
  const { token } = await params;
  const sp = (await searchParams) ?? {};
  const v = await loadVoice(token);
  if (!v) return <Shell><div className="card"><h2>This link isn’t working.</h2><p>Please ask your Program Coordinator for a new My Voice card.</p></div></Shell>;
  const { adult, name } = v;

  // A staff member is signed in on this device (e.g. the house tablet): sign out first, so the resident's page
  // stays private and the staff portal isn't one tap away.
  const { profile } = await getCurrentUser();
  if (profile) {
    return (
      <Shell adult={adult}>
        <h1>🔒 Staff are signed in on this device</h1>
        <p>To keep {name}’s My Voice private, the staff member signed in here needs to sign out first. Then open My Voice again.</p>
        <form action="/auth/signout" method="post"><button>Sign out of the staff portal</button></form>
      </Shell>
    );
  }

  // First time: choose a PIN.
  if (!v.access.pin_hash) {
    return (
      <Shell adult={adult}>
        <h1>🗣️ Hi {name}! This is My Voice.</h1>
        <p>This is your own page to tell us how you are and what you think. First, choose a <strong>4-number PIN</strong>. Don’t tell anyone. Staff can’t see it.</p>
        <Note sp={sp} />
        <form action={setPin} className="card mv-pin">
          <input type="hidden" name="token" value={token} />
          <label>My PIN<input name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="new-password" type="password" required /></label>
          <label>Type it again<input name="pin2" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="new-password" type="password" required /></label>
          <button>Save my PIN</button>
        </form>
      </Shell>
    );
  }
  // Signed out: enter the PIN.
  if (!(await hasSession(token))) {
    return (
      <Shell adult={adult}>
        <h1>🗣️ Hi {name}!</h1>
        <Note sp={sp} />
        <form action={enterPin} className="card mv-pin">
          <input type="hidden" name="token" value={token} />
          <label>Enter your PIN<input name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="current-password" type="password" required autoFocus /></label>
          <button>Open My Voice</button>
        </form>
        <p className="small muted">Forgot your PIN? Ask your Program Coordinator to reset it.</p>
        <Help adult={adult} />
      </Shell>
    );
  }

  const view = sp.v ?? '';
  const back = <p className="small"><Link href={`/f/voice/${token}`}>← Back to My Voice</Link></p>;
  const signOutForm = (
    <form action={signOut} style={{ marginTop: 18 }}><input type="hidden" name="token" value={token} /><button className="secondary">🔒 Sign out</button></form>
  );

  // 🆘 I don't feel safe
  if (view === 'unsafe') {
    return (
      <Shell adult={adult}>{back}
        <h1>🆘 I don’t feel safe</h1>
        <p><strong>If you are in danger right now, call 911.</strong></p>
        <form action={sendMessage} className="card">
          <input type="hidden" name="token" value={token} /><input type="hidden" name="kind" value="unsafe" />
          <p>Pressing the button tells the <strong>Program Manager and a director</strong> right away. They are not the staff on shift today.</p>
          <label>You can tell us what is happening (you don’t have to)<textarea name="body" rows={4} maxLength={3000} /></label>
          <Recorder />
          <button className="mv-sos">🆘 Send for help now</button>
        </form>
        <Help adult={adult} />
      </Shell>
    );
  }
  if (view === 'unsafe-sent') {
    return (
      <Shell adult={adult}>
        <h1>💚 We got your message</h1>
        <p>The Program Manager and a director have been told. Someone will come to check on you very soon.</p>
        <p><strong>If you are in danger right now, call 911.</strong></p>
        <Help adult={adult} />
        <p><Link href={`/f/voice/${token}`}>← Back to My Voice</Link></p>
        {signOutForm}
      </Shell>
    );
  }

  // 💬 Say something / 🎯 My plan
  if (view === 'say' || view === 'plan') {
    const plan = view === 'plan';
    return (
      <Shell adult={adult}>{back}
        <h1>{plan ? '🎯 My plan' : '💬 I want to say something'}</h1>
        {plan && <p>What do you want in your plan? Goals, things you want to try, people you want at your meeting, what is working and what isn’t.</p>}
        <Note sp={sp} />
        <form action={sendMessage} className="card">
          <input type="hidden" name="token" value={token} />
          {plan ? <input type="hidden" name="kind" value="plan" /> : (
            <fieldset className="mv-choices"><legend>What is it?</legend>
              {['idea', 'worry', 'complaint', 'thanks'].map((k) => (
                <label key={k} className="mv-choice"><input type="radio" name="kind" value={k} required /> {KINDS[k].icon} {KINDS[k].label}</label>
              ))}
            </fieldset>
          )}
          <label>{plan ? 'What I want' : 'Tell us'}<textarea name="body" rows={5} maxLength={3000} /></label>
          <Recorder />
          <fieldset className="mv-choices"><legend>Who should read it?</legend>
            <label className="mv-choice"><input type="radio" name="send_to" value="pc" defaultChecked /> 🏠 My Program Coordinator</label>
            <label className="mv-choice"><input type="radio" name="send_to" value="outside" /> 🔐 Someone outside my house (Program Manager or director). Staff at my house won’t see it.</label>
          </fieldset>
          <button>Send</button>
        </form>
        {!plan && <p className="small">You can also call someone outside Evergreen: see the numbers on the main page.</p>}
      </Shell>
    );
  }

  // 📜 My rights
  if (view === 'rights') {
    return (
      <Shell adult={adult}>{back}
        <h1>📜 My rights</h1>
        {adult ? (
          <ul className="mv-easy-list">{RIGHTS_ADULT.map(([i, txt]) => <li key={txt}><span aria-hidden="true">{i}</span> {txt}</li>)}</ul>
        ) : (
          <>
            <p>When you live in care in B.C., the law gives you rights. Here they are in plain words:</p>
            <ul className="mv-rights">{RIGHTS_YOUTH.map((x) => <li key={x}>{x}</li>)}</ul>
          </>
        )}
        <p>If you think one of your rights isn’t being respected, tell us with <Link href={`/f/voice/${token}?v=say`}>💬 I want to say something</Link>, or call someone outside Evergreen:</p>
        <Help adult={adult} />
      </Shell>
    );
  }

  // 📬 My messages and replies
  if (view === 'messages') {
    const { data: msgs } = await v.admin.from('voice_messages').select('id, ref, kind, body, audio_path, status, created_at, voice_replies(body, by_title, created_at)')
      .eq('resident_id', v.resident.id).order('created_at', { ascending: false }).limit(30);
    return (
      <Shell adult={adult}>{back}
        <h1>📬 My messages</h1>
        <Note sp={sp} />
        {!msgs?.length ? <p className="muted">You haven’t sent anything yet.</p> : msgs.map((m) => (
          <div key={m.id} className="card">
            <p className="small muted">{KINDS[m.kind]?.icon} {KINDS[m.kind]?.label} · {new Date(m.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Vancouver', month: 'short', day: 'numeric' })} · ref. {m.ref}</p>
            {m.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p> : m.audio_path ? <p>🎤 Voice note</p> : null}
            {(m.voice_replies ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r, i) => (
              <div key={i} className="mv-reply"><strong>{r.by_title}:</strong> <span style={{ whiteSpace: 'pre-wrap' }}>{r.body}</span></div>
            ))}
            {!(m.voice_replies ?? []).length && <p className="small muted">Waiting for a reply.</p>}
          </div>
        ))}
      </Shell>
    );
  }

  // Home: the buttons.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });
  const { data: moodToday } = await v.admin.from('voice_moods').select('mood').eq('resident_id', v.resident.id).eq('day', today).maybeSingle();
  const { count: unread } = await v.admin.from('voice_messages').select('id', { count: 'exact', head: true }).eq('resident_id', v.resident.id).eq('status', 'Replied');
  return (
    <Shell adult={adult}>
      <h1>🗣️ Hi {name}!</h1>
      <Note sp={sp} />
      <form action={saveMood} className="card">
        <input type="hidden" name="token" value={token} />
        <h2 style={{ marginTop: 0 }}>How am I today?</h2>
        <div className="mv-moods">
          {Object.entries(MOODS).map(([k, m]) => (
            <button key={k} name="mood" value={k} className={`mv-mood${moodToday?.mood === k ? ' on' : ''}`} aria-pressed={moodToday?.mood === k}>
              <span aria-hidden="true">{m.icon}</span>{m.label}
            </button>
          ))}
        </div>
      </form>
      <div className="mv-tiles">
        <Link className="mv-tile" href={`/f/voice/${token}?v=say`}><span>💬</span>I want to say something</Link>
        <Link className="mv-tile mv-red" href={`/f/voice/${token}?v=unsafe`}><span>🆘</span>I don’t feel safe</Link>
        <Link className="mv-tile" href={`/f/voice/${token}?v=rights`}><span>📜</span>My rights</Link>
        <Link className="mv-tile" href={`/f/voice/${token}?v=plan`}><span>🎯</span>My plan</Link>
        <Link className="mv-tile" href={`/f/voice/${token}?v=messages`}><span>📬</span>My messages{unread ? ` (${unread} replied)` : ''}</Link>
      </div>
      <Help adult={adult} />
      {signOutForm}
    </Shell>
  );
}
