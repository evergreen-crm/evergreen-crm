// Sends email through Resend (resend.com). Needs RESEND_API_KEY in Vercel (never in the code).
import 'server-only';

export const emailReady = () => !!process.env.RESEND_API_KEY;

// attachments: optional [{ filename, content }] with content as base64 text.
// scheduledAt: optional ISO time; Resend holds the email until then (used to send a file's password a few minutes later).
export async function sendEmail({ to, subject, html, text, attachments, scheduledAt }) {
  if (!process.env.RESEND_API_KEY) return { error: 'Email sending is not set up yet.' };
  const from = process.env.EMAIL_FROM || 'Evergreen Community Care <no-reply@evergreencommunitycare.com>';
  // A network drop (e.g. ECONNRESET) returns an error instead of crashing, so the caller can retry.
  let res;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, text, ...(attachments?.length ? { attachments } : {}), ...(scheduledAt ? { scheduled_at: scheduledAt } : {}) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    return { error: `Email could not be sent (network: ${e?.cause?.code ?? e?.name ?? 'error'}).` };
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json())?.message ?? ''; } catch {}
    return { error: `Email could not be sent${detail ? `: ${detail}` : ''}.` };
  }
  return { ok: true };
}
