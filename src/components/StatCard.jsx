import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Small decorative trend line from real trailing-day values (not invented
// movement) — flat or empty data draws a flat/empty line, it doesn't fake
// a slope. Values are normalized to the viewBox height only, no axis.
function Sparkline({ values, color }) {
  if (!values || values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const w = 56, h = 20;
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - ((v - min) / range) * h,
  ]);
  // Smoothed through the same real points (quadratic curve via midpoints),
  // not a different line — straight polyline segments between sparse daily
  // values read as jagged/broken; this just draws the same data with less
  // visual noise.
  let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const mx = (px + x) / 2, my = (py + y) / 2;
    d += ` Q ${px.toFixed(1)},${py.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
    if (i === pts.length - 1) d += ` L ${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="absolute right-3 bottom-3 w-14 h-5 opacity-80 pointer-events-none" preserveAspectRatio="none">
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Compact stat card: icon + label on top, big number and a small delta
// pill inline beside it on the row below, with an optional trailing-day
// sparkline tucked in the bottom-right corner.
export default function StatCard({ label, value, sublabel, variation: v, icon: Icon, accent, onClick, sparkline }) {
  const positive = v >= 0;
  // A binary "short or long" cutoff made sibling cards in the same row
  // look mismatched: "$181.500" (8 chars) rendered at the full 26px size
  // while "$1.318.750" (10 chars) — one digit longer — dropped straight to
  // the small 2-line size right next to it. Three tiers instead of two:
  // single digits/short counts stay big, most currency amounts land on a
  // medium size that still fits one line, and only genuinely long text
  // (a product/client name) wraps onto 2 lines.
  const len = typeof value === 'string' ? value.length : String(value ?? '').length;
  const isLongText = len > 10;
  // Truncated to one line (not line-clamp-2) so a long product/client name
  // doesn't make this card taller than its row neighbor — the title
  // attribute below still shows the full text on hover.
  const sizeClass = isLongText
    ? 'text-sm sm:text-base leading-snug truncate'
    : len > 6
      ? 'text-base sm:text-xl leading-tight truncate'
      : 'text-lg sm:text-[26px] leading-none truncate';
  return (
    <div
      onClick={onClick}
      className={cn(
        'relative bg-card rounded-2xl border border-border p-3 sm:p-4 flex flex-col gap-2 sm:gap-3 min-w-0 overflow-hidden',
        onClick && 'cursor-pointer hover:border-primary/30 transition-colors'
      )}
    >
      {sparkline && <Sparkline values={sparkline} color={accent || 'hsl(var(--primary))'} />}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        {Icon && (
          <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0" style={accent ? { background: accent + '1a', color: accent } : { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}>
            <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </span>
        )}
        {/* min-h reserves 2 lines' worth of space even for a short label
            ("Por cobrar") so its value doesn't sit higher than a neighbor
            whose longer label ("Ticket promedio") actually wraps to 2 —
            without it the number row drifted up/down card to card. */}
        <p className="text-xs sm:text-sm text-muted-foreground leading-snug overflow-hidden min-h-[2rem] sm:min-h-[2.25rem] flex items-center">{label}</p>
      </div>
      <div className="flex items-center justify-between gap-2 min-w-0">
        <p title={isLongText ? value : undefined} className={cn('font-bold tracking-tight', sizeClass)}>{value}</p>
        {v !== undefined && v !== null && (
          <span className={cn(
            'inline-flex items-center gap-0.5 text-[11px] sm:text-[12px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
            positive ? 'text-success bg-success/10' : 'text-destructive bg-destructive/10'
          )}>
            {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {positive ? '+' : ''}{v.toFixed(1)}%
          </span>
        )}
      </div>
      {sublabel && <p className="text-[11px] text-muted-foreground truncate -mt-1">{sublabel}</p>}
    </div>
  );
}
