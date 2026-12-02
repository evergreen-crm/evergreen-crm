// Job alerts (Dec 2, 2026): people sign up on the Careers page for the regions they want, confirm by email
// (double opt-in, Canada's anti-spam law), and get one email when a matching job is published.
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { siteOrigin } from '@/lib/signEmail';
import { wageText, regionFor } from '@/lib/jobs';

export const ALERT_CONSENT = 'Yes, send me emails from Evergreen Community Care when a job opens in the regions I chose. I can stop them at any time with the link in every email.';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const site = async () => (process.env.SITE_URL || await siteOrigin()).replace(/\/$/, '');
const isTest = () => process.env.NEXT_PUBLIC_APP_ENV === 'test';

export async function sendConfirm(alert) {
  const base = await site();
  const confirm = `${base}/jobs/alerts?confirm=${alert.token}`;
  const stop = `${base}/jobs/alerts?stop=${alert.token}`;
  const where = alert.regions?.length ? alert.regions.join(', ') : 'every region';
  const sent = await sendEmail({
    to: alert.email,
    subject: 'Confirm your Evergreen job alerts',
    text: `Please confirm you want job alerts from Evergreen Community Care for: ${where}.\n\nConfirm: ${confirm}\n\nIf you didn't ask for this, ignore this email and nothing will be sent.\nStop at any time: ${stop}\n\nEvergreen Community Care`,
    html: `<div style="font-family:Arial,sans-serif;color:#1d2420;max-width:520px"><p>Please confirm you want job alerts from Evergreen Community Care for <strong>${esc(where)}</strong>.</p>
      <p><a href="${confirm}" style="background:#0b5a34;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">Confirm job alerts</a></p>
      <p style="color:#6a736d">If you didn’t ask for this, ignore this email and nothing will be sent.<br><a href="${stop}">Stop job alerts</a></p></div>`,
  });
  if (sent.error && isTest()) return { ok: true, testLink: `/jobs/alerts?confirm=${alert.token}` };
  return sent;
}

// Email every confirmed subscriber whose regions / programs match a newly published posting (once each).
export async function sendJobAlerts(postingId) {
  const admin = createAdminClient();
  const { data: p } = await admin.from('job_postings').select('*').eq('id', postingId).maybeSingle();
  if (!p || p.status !== 'Open') return { sent: 0 };
  const region = regionFor(p);
  const { data: subs } = await admin.from('job_alerts').select('*').not('confirmed_at', 'is', null).is('stopped_at', null);
  const { data: done } = await admin.from('job_alert_sends').select('alert_id').eq('posting_id', p.id);
  const already = new Set((done ?? []).map((d) => d.alert_id));
  const match = (subs ?? []).filter((s) => !already.has(s.id)
    && (!s.regions?.length || s.regions.includes(region) || region === 'Several regions')
    && (!s.programs?.length || p.program === 'Both' || s.programs.includes(p.program)));
  const base = await site();
  let sent = 0;
  for (const s of match) {
    const link = `${base}/jobs/${p.job_id}`;
    const stop = `${base}/jobs/alerts?stop=${s.token}`;
    const pay = wageText(p);
    const r = await sendEmail({
      to: s.email,
      subject: `New job at Evergreen: ${p.title}${p.location ? ` (${p.location})` : ''}`,
      text: `A new job matches your alerts:\n\n${p.title}\n${p.job_id} · ${region}${p.location ? ` · ${p.location}` : ''}\n${p.employment_type}${pay ? ` · ${pay}` : ''}\n${p.closing_date ? `Apply by ${p.closing_date}` : 'Open until filled'}\n\nSee the job and apply: ${link}\n\nStop job alerts: ${stop}\nEvergreen Community Care`,
      html: `<div style="font-family:Arial,sans-serif;color:#1d2420;max-width:520px"><p>A new job matches your alerts:</p>
        <h2 style="margin:4px 0">${esc(p.title)}</h2>
        <p style="color:#6a736d;margin:0">${esc(p.job_id)} · ${esc(region)}${p.location ? ` · ${esc(p.location)}` : ''}</p>
        <p>${esc(p.employment_type)}${pay ? ` · <strong>${esc(pay)}</strong>` : ''}<br>${p.closing_date ? `Apply by ${esc(p.closing_date)}` : 'Open until filled'}</p>
        <p><a href="${link}" style="background:#0b5a34;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">See the job and apply</a></p>
        <p style="color:#6a736d;font-size:12px">You get this because you signed up for Evergreen job alerts. <a href="${stop}">Stop job alerts</a>.</p></div>`,
    });
    const result = r.error ? (isTest() ? 'test portal: not emailed' : r.error.slice(0, 200)) : 'sent';
    await admin.from('job_alert_sends').insert({ alert_id: s.id, posting_id: p.id, result });
    if (!r.error) { sent++; await admin.from('job_alerts').update({ last_sent_at: new Date().toISOString() }).eq('id', s.id); }
  }
  return { sent, matched: match.length };
}
