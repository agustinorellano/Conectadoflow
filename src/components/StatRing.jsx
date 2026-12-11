import React from 'react';
import { cn } from '@/lib/utils';

// Hero ring for ONE metric that's naturally a %-of-something ("Por
// cobrar" = cobrado vs. total) — unlike a plain count or average, the arc
// here actually encodes information instead of decorating an arbitrary
// number. Pending/Cobrado legend sits beside it instead of repeating the
// big amount twice.
export default function StatRing({ label, value, pct, collectedAmount, pendingAmount, icon: Icon, accent, onClick }) {
  const clampedPct = Math.max(0, Math.min(100, pct || 0));
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-card rounded-2xl border border-border p-4 sm:p-5 grid grid-cols-[auto_1fr] gap-4 items-center',
        onClick && 'cursor-pointer hover:border-primary/30 transition-colors'
      )}
    >
      <div className="relative w-[104px] h-[104px] shrink-0">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            padding: 9,
            background: `conic-gradient(hsl(var(--success)) ${clampedPct}%, ${accent || 'hsl(var(--primary))'}33 0)`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
        <div className="absolute inset-[9px] rounded-full bg-card flex flex-col items-center justify-center gap-1">
          {Icon && (
            <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={accent ? { background: accent + '1a', color: accent } : { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}>
              <Icon className="w-3.5 h-3.5" />
            </span>
          )}
          <p className="text-base font-bold tracking-tight leading-none tabular-nums truncate max-w-[80px]" title={value}>{value}</p>
          <p className="text-[11px] font-semibold text-success">{clampedPct.toFixed(0)}% cobrado</p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground mb-1.5">{label}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'hsl(var(--success))' }} />
            Cobrado <span className="font-semibold text-foreground">{collectedAmount}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accent }} />
            Pendiente <span className="font-semibold text-foreground">{pendingAmount}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
