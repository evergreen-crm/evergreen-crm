// Password-protected attachments (Nov 30, 2026 – Melvin's Option 1).
// Every PDF the CRM emails is:
//   1. stamped on each page "CONFIDENTIAL – sent to <name> on <date>",
//   2. locked with strong encryption (AES-256) and a new automatic password,
//   3. sent in email 1 (the file), with the password in a separate email 2 a few minutes later.
// Only send to an address that was already confirmed with a 6-digit code or a portal sign-in (callers check).
// Neither email names the document or a youth: just a reference number. The password is never stored.
import 'server-only';
import { randomInt, randomBytes } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';
import { sendEmail, emailReady } from '@/lib/email';
import { createAdminClient, adminKey } from '@/lib/supabase/admin';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// No look-alike characters (0/O, 1/l/I), so the password is easy to type from a phone.
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const pick = (n) => Array.from({ length: n }, () => ABC[randomInt(ABC.length)]).join('');
export const makePassword = () => `${pick(4)}-${pick(4)}-${pick(4)}`;
export const makeRef = () => `ECC-${pick(3).toUpperCase()}${randomInt(100, 999)}`.replace(/[^A-Z0-9-]/g, 'X');
const bcDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: 'long', day: 'numeric' });
const PASSWORD_DELAY_MIN = 3;

// Stamp a small confidential line at the bottom of every page.
export async function stampConfidential(bytes, name, when = new Date()) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const line = `CONFIDENTIAL – sent to ${String(name || 'the recipient').slice(0, 60)} on ${bcDate(when)} – Evergreen Community Care`;
  for (const page of doc.getPages()) {
    const { width } = page.getSize();
    const size = 7.5;
    const w = font.widthOfTextAtSize(line, size);
    page.drawText(line, { x: Math.max(18, (width - w) / 2), y: 8, size, font, color: rgb(0.62, 0.11, 0.11) });
  }
  return doc.save();
}

// Lock the PDF: opens only with the password; printing allowed; editing and copying text not allowed.
export async function lockPdf(bytes, password) {
  return encryptPDF(new Uint8Array(bytes), password, {
    ownerPassword: randomBytes(24).toString('base64url'), // thrown away: nobody can unlock editing
    allowPrinting: true, allowCopying: false, allowModifying: false, allowAnnotating: false, allowFillingForms: false,
  });
}

const shell = (inner) => `<div style="font-family:Arial,sans-serif;color:#1d2420;max-width:540px;line-height:1.45">${inner}
  <p style="color:#6a736d;font-size:12px;margin-top:24px">Evergreen Community Care Inc. · Supporting Growth. Building Futures.<br>If you weren’t expecting this, please don’t open it. Delete it and reply to let us know.</p></div>`;

/**
 * Send PDFs locked with a password, password in a second email.
 * @param {object} o
 * @param {string} o.to        confirmed email address
 * @param {string} o.name      recipient's name (greeting and page stamp)
 * @param {string} o.kind      'signed_copy' | 'orientation_certificate' | ...
 * @param {string} [o.sourceId]
 * @param {string} o.intro     one plain sentence for email 1, with no youth names, e.g. "the document you signed"
 * @param {{filename?: string, bytes: Uint8Array}[]} o.files
 * @returns {Promise<{ok?: true, ref?: string, error?: string}>}
 */
export async function sendProtectedFiles({ to, name, kind, sourceId = null, intro, files }) {
  if (!emailReady()) return { error: 'Email sending is not set up yet.' };
  if (!to || !files?.length) return { error: 'Nothing to send.' };
  const ref = makeRef();
  const password = makePassword();
  const when = new Date();
  const attachments = [];
  const names = [];
  try {
    for (const [i, f] of files.entries()) {
      const locked = await lockPdf(await stampConfidential(f.bytes, name, when), password);
      const content = Buffer.from(locked).toString('base64');
      if (content.length > 20_000_000) return { error: 'The file is too big to email.' };
      const filename = `Evergreen-${ref}${files.length > 1 ? `-${i + 1}` : ''}.pdf`;
      attachments.push({ filename, content });
      names.push(filename);
    }
  } catch (e) {
    return { error: `The file could not be locked (${e?.message ?? 'error'}), so it was not sent.` };
  }

  const hello = `<p>Hello ${esc(name || '')},</p>`;
  const one = await sendEmail({
    to, subject: `Document from Evergreen Community Care (ref. ${ref})`,
    html: shell(`${hello}<p>Attached is ${esc(intro)}. For your privacy the file is locked with a password.</p>
      <p><strong>The password comes in a separate email in a few minutes</strong> (subject: “Password for Evergreen document ${ref}”).</p>
      <p style="font-size:13px">Open the PDF in any PDF reader (Adobe Reader, your phone, Preview on Mac, or Microsoft Edge) and type the password when asked.</p>`),
    text: `Hello ${name || ''},\n\nAttached is ${intro}. For your privacy the file is locked with a password.\n\nThe password comes in a separate email in a few minutes (subject: "Password for Evergreen document ${ref}").\n\nEvergreen Community Care`,
    attachments,
  });
  let two = { error: 'not sent' };
  if (one.ok) {
    const mail = {
      to, subject: `Password for Evergreen document ${ref}`,
      html: shell(`${hello}<p>Here is the password for the file <strong>Evergreen-${ref}.pdf</strong> we just emailed you:</p>
        <p style="font-size:22px;font-family:Consolas,monospace;letter-spacing:2px;background:#f3f6f4;padding:12px 16px;border-radius:6px;display:inline-block">${esc(password)}</p>
        <p style="font-size:13px">Capital letters matter. Please don’t forward this email together with the file.</p>`),
      text: `Hello ${name || ''},\n\nThe password for the file Evergreen-${ref}.pdf is:\n\n${password}\n\nCapital letters matter. Please don't forward this email together with the file.\n\nEvergreen Community Care`,
    };
    two = await sendEmail({ ...mail, scheduledAt: new Date(Date.now() + PASSWORD_DELAY_MIN * 60e3).toISOString() });
    if (two.error) two = await sendEmail(mail); // if scheduling isn't available, send it now
  }

  if (adminKey()) {
    try {
      await createAdminClient().from('protected_sends').insert({
        ref, to_email: String(to).toLowerCase(), recipient_name: name ?? null, kind, source_id: sourceId,
        file_names: names, file_email_ok: !!one.ok, password_email_ok: !!two.ok, error: one.error ?? two.error ?? null,
      });
    } catch {}
  }
  if (one.error) return { error: one.error };
  if (two.error) return { error: `The file was sent but the password email failed: ${two.error}` };
  return { ok: true, ref };
}
