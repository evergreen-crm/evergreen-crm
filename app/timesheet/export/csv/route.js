// Payroll export files (CSV). Logs each download.
//   ?format=summary (default): one row per person (or per person and house when a house is chosen)
//   ?format=batch: one line per person, house and earnings code — the layout payroll systems import
//   ?house=<id>: only that house
import { getCurrentUser } from '@/lib/auth';
import { todayISO, addDaysISO } from '@/lib/options';
import { payrollCsv, payrollBatchCsv } from '@/lib/payroll';
import { loadPayroll, canExportPayroll, readRange, selectRows } from '@/lib/payrollData';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { supabase, user, profile } = await getCurrentUser();
  if (!user || !profile?.active || !canExportPayroll(profile)) return new Response('Not allowed', { status: 403 });
  const q = new URL(request.url).searchParams;
  const sp = Object.fromEntries(q.entries());
  const format = q.get('format') === 'batch' ? 'batch' : 'summary';
  const f = { house: q.get('house') || '', person: q.get('person') || '', role: q.get('role') || '' };
  const house = f.house;
  const data = await loadPayroll(supabase, readRange(sp, todayISO()));
  // Batch: always per person and house (department). Summary: per person, or per person and house when a house is chosen.
  const rows = format === 'batch' ? selectRows({ ...data, rows: data.byHouse }, f, { team: false }) : selectRows(data, f);
  const total = rows.reduce((a, r) => a + r.total, 0);
  await supabase.from('payroll_exports').insert({
    period_start: data.period.start, period_end: data.period.end, exported_by: user.id,
    people: new Set(rows.map((r) => r.profile_id)).size, total_hours: Math.round(total * 100) / 100, not_approved: data.notApproved.length,
  });
  const body = format === 'batch'
    ? payrollBatchCsv({ period: data.period, rows, houseName: data.houseName, houseCode: data.houseCode })
    : payrollCsv({ period: data.period, rows, houseName: data.houseName });
  const tag = house ? `-${data.houseCode(house === 'none' ? null : house).toLowerCase()}` : '';
  return new Response('﻿' + body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="evergreen-payroll-${format}${tag}-${data.period.start}-to-${data.period.end}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
