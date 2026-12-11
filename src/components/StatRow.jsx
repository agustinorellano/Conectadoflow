import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Simple horizontal row — the companion to StatRing: metrics that aren't
// naturally a %-of-something (a count, an average) don't get a ring, just
// icon + label/value and, where there's one, the trend pill.
export default function StatRow({ label, value, sublabel, variation: v, icon: Icon, accent, onClick }) {
  const hasVariation = v !== undefined && v !== null;
  const positive = v >= 0;
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-card rounded-2xl border border-border p-3 flex items-center gap-3 min-w-0',
        onClick && 'cursor-pointer hover:border-primary/30 transition-colors'
      )}
    >
      {Icon && (
        <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={accent ? { background: accent + '1a', color: accent } : { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}>
          <Icon className="w-4 h-4" />
        </span>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground truncate">{label}</p>
        <p title={value} className="text-base font-bold tracking-tight tabular-nums truncate">{value}</p>
        {sublabel && <p className="text-[11px] text-muted-foreground truncate">{sublabel}</p>}
      </div>
      {hasVariation && (
        <span className={cn(
          'inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
          positive ? 'text-success bg-success/10' : 'text-destructive bg-destructive/10'
        )}>
          {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          {positive ? '+' : ''}{v.toFixed(1)}%
        </span>
      )}
    </div>
  );
}
