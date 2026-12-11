import React from 'react';
import { cn } from '@/lib/utils';

// Alternative to StatCard: same props, a ring instead of a card border —
// the ring arc doubles as the trend indicator (green/red) where there's a
// variation, so a short value doesn't need a separate pill. Works well for
// a number or short amount; a long value (a product name) still truncates
// inside, with the title tooltip as the fallback to read it in full.
export default function StatCircle({ label, value, sublabel, variation: v, icon: Icon, accent, onClick }) {
  const hasVariation = v !== undefined && v !== null;
  const positive = v >= 0;
  const ringColor = hasVariation ? (positive ? 'hsl(var(--success))' : 'hsl(var(--destructive))') : 'hsl(var(--border))';
  // Minimum 10% so a 0%/flat variation still shows a sliver of the ring
  // instead of looking identical to "no trend data at all".
  const ringPct = hasVariation ? Math.max(10, Math.min(100, Math.abs(v))) : 100;
  const len = typeof value === 'string' ? value.length : String(value ?? '').length;
  const isLongText = len > 8;

  return (
    <div
      onClick={onClick}
      className={cn('flex flex-col items-center gap-2 min-w-0', onClick && 'cursor-pointer group')}
    >
      <div className="relative w-[84px] h-[84px] sm:w-[92px] sm:h-[92px] shrink-0">
        <div
          className="absolute inset-0 rounded-full transition-transform"
          style={{
            padding: 3,
            background: `conic-gradient(${ringColor} ${ringPct}%, hsl(var(--border)) 0)`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
        <div className={cn('absolute inset-[3px] rounded-full bg-card flex flex-col items-center justify-center gap-1 px-2', onClick && 'group-hover:bg-accent/40 transition-colors')}>
          {Icon && (
            <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={accent ? { background: accent + '1a', color: accent } : { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}>
              <Icon className="w-3.5 h-3.5" />
            </span>
          )}
          <p title={isLongText ? value : undefined} className="text-sm font-bold tracking-tight leading-none truncate max-w-full">{value}</p>
        </div>
      </div>
      <div className="text-center min-w-0">
        <p className="text-xs text-muted-foreground leading-snug truncate max-w-[104px]">{label}</p>
        {sublabel && <p className="text-[11px] text-muted-foreground truncate max-w-[104px]">{sublabel}</p>}
        {hasVariation && (
          <p className={cn('text-[11px] font-semibold', positive ? 'text-success' : 'text-destructive')}>{positive ? '+' : ''}{v.toFixed(1)}%</p>
        )}
      </div>
    </div>
  );
}
