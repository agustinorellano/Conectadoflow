import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/flowUtils';
import { cn } from '@/lib/utils';

// Donut geometry: a ring built from stacked SVG circle strokes, each
// dash-arrayed to its own share and offset by the sum of the shares before
// it — same trick as a single conic-gradient but works in plain SVG and
// keeps per-segment rounded caps/colors easy to style individually.
const R = 15.5;
const CIRC = 2 * Math.PI * R;

const COLORS = ['#465BE8', '#22c55e', '#f59e0b', '#8b5cf6', '#0ea5e9', '#f97316', '#ec4899', '#14b8a6'];

// Short, readable label for the colored badge when the entity name is long
// (e.g. "Banco Santander Río" -> "SANT") — same idea as a brand mark
// without needing real logo assets.
function badgeLabel(name) {
  const clean = (name || '').trim();
  if (!clean) return '—';
  if (clean.length <= 10) return clean;
  const significant = clean.split(/\s+/).filter(w => !['de', 'la', 'el', 'los', 'las'].includes(w.toLowerCase()));
  const word = significant[0] || clean;
  // A plain 10-char slice of a single long word cut mid-syllable ("Transferencia"
  // -> "Transferen") — this abbreviates at a shorter, cleaner cut instead.
  return word.length <= 10 ? word : `${word.slice(0, 6)}.`;
}

export default function SalesByEntityChart({ sales, currency }) {
  const [metric, setMetric] = useState('revenue');
  const metrics = [
    { key: 'revenue', label: 'Facturación' },
    { key: 'sales', label: 'Cantidad' },
  ];

  const data = useMemo(() => {
    const map = {};
    sales.forEach(s => {
      const entity = s.bank_entity || s.payment_method || 'Sin especificar';
      if (!map[entity]) map[entity] = { name: entity, revenue: 0, sales: 0 };
      map[entity].revenue += Number(s.total_amount) || 0;
      map[entity].sales++;
    });
    const sorted = Object.values(map).sort((a, b) => b[metric] - a[metric]).slice(0, 6);
    const total = sorted.reduce((s, x) => s + x[metric], 0) || 1;
    let cumulative = 0;
    return sorted.map((x, i) => {
      const share = (x[metric] / total) * 100;
      const dashOffset = -((cumulative / 100) * CIRC);
      cumulative += share;
      return { ...x, color: COLORS[i % COLORS.length], share, dashOffset };
    });
  }, [sales, metric]);

  const total = data.reduce((s, x) => s + x[metric], 0);
  const totalLabel = metric === 'revenue' ? formatCurrency(total, currency) : `${total} ventas`;

  return (
    <div className="h-full flex flex-col bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Ventas <span className="text-foreground">por entidad</span>
        </h2>
        <div className="flex gap-1">
          {metrics.map(m => (
            <button key={m.key} onClick={() => setMetric(m.key)}
              className={cn('px-3 py-1.5 rounded-lg text-xs font-medium', metric === m.key ? 'bg-primary text-primary-foreground' : 'bg-secondary border border-border')}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {data.length === 0 ? <p className="text-sm text-muted-foreground py-8 text-center flex-1 flex items-center justify-center">Sin datos de ventas</p> : (
        // flex-1 + items-center: cuando esta tarjeta queda al lado de una más
        // alta (el gráfico de Ingresos) y se estira a su altura, el contenido
        // se centra en el espacio disponible en vez de quedar pegado arriba
        // con un hueco vacío abajo.
        <div className="flex-1 flex items-center gap-5">
          <div className="relative w-[128px] h-[128px] shrink-0">
            <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
              <circle cx="18" cy="18" r={R} fill="none" stroke="hsl(var(--border))" strokeWidth="4" />
              {data.map(d => (
                <circle key={d.name} cx="18" cy="18" r={R} fill="none" stroke={d.color} strokeWidth="4" strokeLinecap="round"
                  strokeDasharray={`${Math.max((d.share / 100) * CIRC - 1, 0)} ${CIRC}`} strokeDashoffset={d.dashOffset} />
              ))}
            </svg>
            <div className="absolute inset-[18px] rounded-full bg-card flex flex-col items-center justify-center gap-0.5 px-1">
              <p className="text-sm font-bold tracking-tight tabular-nums truncate max-w-full" title={totalLabel}>{totalLabel}</p>
              <p className="text-[10px] text-muted-foreground">Total</p>
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-2.5">
            {data.map(d => (
              <div key={d.name} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2 min-w-0" title={d.name}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.color }} />
                  <span className="truncate">{badgeLabel(d.name)}</span>
                </span>
                <span className="font-bold tabular-nums shrink-0">{d.share.toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
