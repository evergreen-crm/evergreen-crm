// Excel download for one kind (lib/excelDownloads.js), read with the signed-in person's own access.
import { getCurrentUser } from '@/lib/auth';
import { KINDS, buildWorkbook } from '@/lib/excelDownloads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request, { params }) {
  const { kind } = await params;
  const k = KINDS[kind];
  if (!k) return new Response('Not found', { status: 404 });
  const { supabase, user, profile } = await getCurrentUser();
  if (!user || !profile?.active || !k.who(profile)) return new Response('Not allowed', { status: 403 });
  const sp = new URL(request.url).searchParams;
  const to = ISO.test(sp.get('to') ?? '') ? sp.get('to') : new Intl.DateTimeFormat('en-CA', { timeZone: 'Etc/GMT+7' }).format(new Date());
  let from = ISO.test(sp.get('from') ?? '') ? sp.get('from') : `${to.slice(0, 7)}-01`;
  if (from > to) from = to;
  if ((Date.parse(to) - Date.parse(from)) / 864e5 > 731) return new Response('Choose two years or less.', { status: 400 });
  const house = /^[0-9a-f-]{36}$/i.test(sp.get('house') ?? '') ? sp.get('house') : null;
  let rows, houseName = '';
  try {
    rows = await k.rows(supabase, { from, to, house });
    if (house) houseName = (await supabase.from('homes').select('name').eq('id', house).maybeSingle()).data?.name ?? '';
  } catch (e) { return new Response('Could not build the file: ' + (e?.message ?? e), { status: 500 }); }
  if (sp.get('preview') === '1') {
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const back = `/downloads`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(k.label)} preview · Evergreen</title>
<style>body{font:14px system-ui,sans-serif;margin:16px;color:#1d2b22}table{border-collapse:collapse;font-size:12px}th,td{border:1px solid #d7e0da;padding:4px 6px;text-align:left;vertical-align:top}th{background:#e6efe8}</style></head><body>
<p><a href="${back}">← Excel downloads</a></p><h1>${esc(k.icon)} ${esc(k.label)}</h1>
<p>${esc(from)} to ${esc(to)} · ${esc(houseName || 'all houses you can see')} · <strong>${rows.length} rows</strong>${rows.length > 25 ? ' (first 25 shown)' : ''}</p>
<p><a href="?${esc(new URLSearchParams({ from, to, ...(house ? { house } : {}) }).toString())}">⬇ Download the Excel file</a></p>
<table><thead><tr>${k.cols.map(([h]) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0, 25).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const buf = await buildWorkbook(kind, rows, { from, to, houseName });
  const slug = houseName ? '-' + houseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="evergreen-${kind}${slug}-${from}-to-${to}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
