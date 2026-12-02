// 📞 On-call helpers (supabase/on-call.sql). Times are entered in BC time.
const TZ = 'America/Vancouver';

// "2026-12-05T17:00" typed in BC time → an exact moment (ISO), whatever the server's own time zone.
export function bcToISO(local) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local ?? '')) return null;
  const guess = new Date(`${local}:00Z`);
  const diff = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' })) - new Date(guess.toLocaleString('en-US', { timeZone: TZ }));
  return new Date(guess.getTime() + diff).toISOString();
}
export const bcWhen = (iso) => new Date(iso).toLocaleString('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const bcInput = (d) => { // Date → "YYYY-MM-DDTHH:MM" in BC time, for <input type="datetime-local">
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};

// Quick choices: tonight 5 pm–8 am, this weekend Fri 5 pm–Mon 8 am, a week Mon 9 am–Mon 9 am.
export function presets(now = new Date()) {
  const today = bcInput(now).slice(0, 10);
  const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
  const add = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dow = dayOf(today);
  const fri = add(today, (5 - dow + 7) % 7);
  const mon = add(today, ((1 - dow + 7) % 7) || 7);
  return [
    { key: 'tonight', label: 'Tonight (5 pm – 8 am)', from: `${today}T17:00`, to: `${add(today, 1)}T08:00` },
    { key: 'weekend', label: 'This weekend (Fri 5 pm – Mon 8 am)', from: `${fri}T17:00`, to: `${add(fri, 3)}T08:00` },
    { key: 'week', label: 'Next week (Mon 9 am – Mon 9 am)', from: `${mon}T09:00`, to: `${add(mon, 7)}T09:00` },
  ];
}

// After-hours stretches (weekdays 5 pm–9 am, weekends all day) in the next `days` days with no primary on call.
export function gaps(rows, homeId, days = 7, now = new Date()) {
  const cover = rows.filter((r) => r.role === 'primary' && (r.home_id === homeId || r.home_id === null)).map((r) => [new Date(r.starts_at).getTime(), new Date(r.ends_at).getTime()]);
  const out = [];
  let start = null;
  const t0 = Math.ceil(now.getTime() / 3600e3) * 3600e3;
  for (let t = t0; t < t0 + days * 86400e3; t += 3600e3) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    const h = Number(parts.hour) % 24;
    const afterHours = ['Sat', 'Sun'].includes(parts.weekday) || h >= 17 || h < 9;
    const covered = cover.some(([a, b]) => t >= a && t < b);
    if (afterHours && !covered) { if (start === null) start = t; }
    else if (start !== null) { out.push([start, t]); start = null; }
  }
  if (start !== null) out.push([start, t0 + days * 86400e3]);
  return out.map(([a, b]) => ({ from: new Date(a).toISOString(), to: new Date(b).toISOString() }));
}
