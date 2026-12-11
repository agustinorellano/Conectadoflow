// Shared time-series helpers for revenue charts (Dashboard KPI sparklines
// and the Ingresos/reporte-de-ventas card).

// Buckets records into `days` trailing days starting at `start` (counts, or
// a summed value when valueFn is given).
function buildWindowSeries(records, dateField, valueFn, start, days) {
  const buckets = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return { time: d.getTime(), total: 0 };
  });
  records.forEach(r => {
    const raw = r[dateField];
    if (!raw) return;
    const d = new Date(raw);
    d.setHours(0, 0, 0, 0);
    const bucket = buckets.find(b => b.time === d.getTime());
    if (bucket) bucket.total += valueFn ? valueFn(r) : 1;
  });
  return buckets.map(b => b.total);
}

// Same bucket count as buildPeriodSeries would use for this period — kept
// separate so a caller can line up a "período anterior" window of the same
// length before it, without re-deriving the day count by hand.
export function periodDays(period) {
  const now = new Date();
  return { today: 1, '7d': 7, '30d': 30, month: now.getDate(), '3m': 90, year: 365 }[period] || 30;
}

function groupDaily(daily, start, days) {
  const maxPoints = 14;
  if (days <= maxPoints) {
    return daily.map((v, i) => {
      const d = new Date(start); d.setDate(d.getDate() + i);
      return { label: d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }), value: v };
    });
  }
  const bucketSize = Math.ceil(days / maxPoints);
  const grouped = [];
  for (let i = 0; i < days; i += bucketSize) {
    const slice = daily.slice(i, i + bucketSize);
    const d = new Date(start); d.setDate(d.getDate() + i);
    grouped.push({ label: d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }), value: slice.reduce((a, b) => a + b, 0) });
  }
  return grouped;
}

// Revenue series bucketed to fit a given period: daily for short windows,
// grouped into ~14 points for longer ones so the chart stays readable.
// `offsetWindows` shifts the whole window back by that many period-lengths
// (1 = the immediately preceding, non-overlapping period) — used to draw
// the "período anterior" comparison line on the same x-axis as the current
// one, bucket-for-bucket, instead of by calendar date.
export function buildPeriodSeries(sales, period, offsetWindows = 0) {
  const days = periodDays(period);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1) - days * offsetWindows);

  const notCancelled = sales.filter(s => s.status !== 'Cancelada');
  const daily = buildWindowSeries(notCancelled, 'date', s => Number(s.total_amount) || 0, start, days);
  return groupDaily(daily, start, days);
}

// Plain trailing-N-days values (no labels, no grouping) — for a small
// decorative KPI sparkline, not a labeled chart. Real daily values, not a
// fabricated trend: a flat/empty result is a correct "nothing happened"
// line rather than invented movement.
//
// `cumulative` sums each day's value with every day before it in the window
// instead of plotting the raw per-day figure. Still 100% real data — just a
// different (and for sparse day-by-day counts, much more readable) measure:
// "clients so far this window" instead of "clients today", which for a small
// business is mostly 0 with the occasional 1-2 and looks like noise, not a
// trend, when plotted directly.
export function buildTrailingValues(records, dateField, valueFn, days = 14, cumulative = false) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  const daily = buildWindowSeries(records, dateField, valueFn, start, days);
  if (!cumulative) return daily;
  let running = 0;
  return daily.map(v => (running += v));
}
