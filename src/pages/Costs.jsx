import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Receipt, Plus, Pencil, Trash2, TrendingUp, TrendingDown, Wallet, Repeat, Power, PowerOff, CalendarClock,
  Home, Zap, Users, Package, Tag, ChevronDown, ListFilter, Info, Search, SlidersHorizontal,
} from 'lucide-react';
import { useData } from '@/lib/DataContext';
import { base44 } from '@/api/base44Client';
import { useEntityList, useEntityMutations } from '@/lib/useEntityQuery';
import { useCurrencyRates } from '@/lib/useCurrencyRates';
import { convertAmount } from '@/lib/currencyRates';
import { buildTrailingValues } from '@/lib/salesSeries';
import EmptyState from '@/components/EmptyState';
import KpiCard from '@/components/KpiCard';
import Badge from '@/components/Badge';
import Modal from '@/components/Modal';
import { StyledSelect } from '@/components/ui/styled-select';
import { formatCurrency, formatDate, inPeriod, previousPeriodAmount, variation } from '@/lib/flowUtils';
import { cn } from '@/lib/utils';

const EXPENSE_CATEGORIES = [
  { value: 'Alquiler', chip: 'bg-destructive/10 text-destructive border-destructive/30', color: 'hsl(var(--destructive))', icon: Home },
  { value: 'Luz', chip: 'bg-warning/15 text-warning border-warning/30', color: 'hsl(var(--warning))', icon: Zap },
  { value: 'Personal', chip: 'bg-primary/10 text-primary border-primary/30', color: 'hsl(var(--primary))', icon: Users },
  { value: 'Insumos', chip: 'bg-success/15 text-success border-success/30', color: 'hsl(var(--success))', icon: Package },
];
const CUSTOM_CHIP = 'bg-secondary text-foreground border-border';
const CUSTOM_COLOR = 'hsl(var(--muted-foreground))';
const categoryStyle = (cat) => EXPENSE_CATEGORIES.find(c => c.value === cat) || { chip: CUSTOM_CHIP, color: CUSTOM_COLOR, icon: Tag };

const PERIOD_OPTIONS = [
  { value: 'month', label: 'Este mes' },
  { value: 'year', label: 'Este año' },
  { value: 'all', label: 'Todo' },
];

const STATUS_OPTIONS = ['Pagado', 'Pendiente'];

// Compartido entre el form de gasto puntual y el de gasto recurrente.
function CategoryPicker({ category, onCategory, customCategory, onCustomCategory }) {
  const isCustom = category === 'custom';
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Categoría</p>
      <div className="flex flex-wrap gap-1.5">
        {EXPENSE_CATEGORIES.map(c => (
          <button key={c.value} type="button" onClick={() => onCategory(c.value)}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium border transition-opacity',
              c.chip, category === c.value ? 'opacity-100 ring-2 ring-offset-1 ring-offset-card' : 'opacity-50 hover:opacity-80')}>
            {c.value}
          </button>
        ))}
        <button type="button" onClick={() => onCategory('custom')}
          className={cn('px-3 py-1.5 rounded-full text-xs font-medium border transition-opacity',
            CUSTOM_CHIP, isCustom ? 'opacity-100 ring-2 ring-offset-1 ring-offset-card' : 'opacity-50 hover:opacity-80')}>
          Otro
        </button>
      </div>
      {isCustom && (
        <input value={customCategory} onChange={e => onCustomCategory(e.target.value)} placeholder="Nombre de la categoría"
          className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
      )}
    </div>
  );
}

// Mismo picker de pills que la categoría, para el estado de pago — Pagado
// por default porque hasta ahora todo gasto cargado se asumía ya pagado.
function StatusPicker({ status, onStatus }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Estado</p>
      <div className="flex gap-1.5">
        {STATUS_OPTIONS.map(s => (
          <button key={s} type="button" onClick={() => onStatus(s)}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium border transition-opacity',
              s === 'Pagado' ? 'bg-success/15 text-success border-success/30' : 'bg-warning/15 text-warning border-warning/30',
              status === s ? 'opacity-100 ring-2 ring-offset-1 ring-offset-card' : 'opacity-50 hover:opacity-80')}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ status, onClick }) {
  const paid = status !== 'Pendiente';
  return (
    <button type="button" onClick={onClick} title="Click para cambiar el estado"
      className={cn('shrink-0', !onClick && 'pointer-events-none')}>
      <Badge variant={paid ? 'success' : 'warning'}>{paid ? 'Pagado' : 'Pendiente'}</Badge>
    </button>
  );
}

// Anillo simple con la categoría que más concentra gastos — un solo valor,
// no un desglose completo, a propósito ("evitar visualizaciones complejas").
function TopCategoryRing({ category, pct, color }) {
  const R = 15.5, CIRC = 2 * Math.PI * R;
  const dash = Math.max((pct / 100) * CIRC - 1, 0);
  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="relative w-28 h-28">
        <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
          <circle cx="18" cy="18" r={R} fill="none" stroke="hsl(var(--border))" strokeWidth="4" />
          <circle cx="18" cy="18" r={R} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
            strokeDasharray={`${dash} ${CIRC}`} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold tabular-nums">{pct}%</span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground text-center truncate max-w-full" title={category}>{category}</p>
    </div>
  );
}

// "Este mes" en forma YYYY-MM, para saber si ya existe un gasto generado
// desde una plantilla recurrente en el mes en curso.
function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function Costs() {
  const { config } = useData();
  const currency = config?.currency || 'ARS';
  const rates = useCurrencyRates();
  const toBase = (amount, cur) => convertAmount(amount, cur || 'ARS', currency, rates);
  const queryClient = useQueryClient();

  const { data: expenses = [], isLoading: loadingExpenses } = useEntityList('Expense', { sort: '-expense_date' });
  const { data: sales = [], isLoading: loadingSales } = useEntityList('Sale', { sort: '-date' });
  const { data: recurring = [], isLoading: loadingRecurring } = useEntityList('RecurringExpense', { sort: 'category' });
  const mutations = useEntityMutations('Expense');
  const recurringMutations = useEntityMutations('RecurringExpense');

  const [period, setPeriod] = useState('month');
  const [form, setForm] = useState(null);
  const [recurringForm, setRecurringForm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [generating, setGenerating] = useState(false);

  // Filtros del listado (independientes del período, que ya acota qué
  // gastos entran en juego antes de llegar acá).
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all'); // all | recurring | extra
  const [sortBy, setSortBy] = useState('date-desc');
  const hasActiveFilters = filterCategory !== 'all' || filterStatus !== 'all' || filterType !== 'all';
  const [collapsedCategories, setCollapsedCategories] = useState(() => new Set());
  const toggleCategoryCollapse = (cat) => setCollapsedCategories(prev => {
    const next = new Set(prev);
    next.has(cat) ? next.delete(cat) : next.add(cat);
    return next;
  });

  // Plantillas activas que ya tienen un gasto real cargado este mes
  // (recurring_expense_id las vincula) vs. las que todavía no.
  const monthKey = currentMonthKey();
  const generatedThisMonth = useMemo(() => new Set(
    expenses.filter(e => e.recurring_expense_id && (e.expense_date || '').slice(0, 7) === monthKey).map(e => e.recurring_expense_id)
  ), [expenses, monthKey]);
  const pendingRecurring = recurring.filter(r => r.is_active !== false && !generatedThisMonth.has(r.id));

  const generatePending = async () => {
    if (pendingRecurring.length === 0) return;
    setGenerating(true);
    try {
      const today = new Date();
      for (const r of pendingRecurring) {
        const day = Math.min(r.day_of_month || 1, 28);
        const date = new Date(today.getFullYear(), today.getMonth(), day).toISOString().slice(0, 10);
        await base44.entities.Expense.create({
          category: r.category, description: r.description, amount: r.amount, currency: r.currency,
          expense_date: date, recurring_expense_id: r.id, status: 'Pendiente',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['Expense'] });
    } finally { setGenerating(false); }
  };

  const fExpenses = useMemo(() => expenses.filter(e => period === 'all' || inPeriod(e.expense_date, period)), [expenses, period]);
  const notCancelledSales = useMemo(() => sales.filter(s => s.status !== 'Cancelada'), [sales]);
  const fSales = useMemo(() => notCancelledSales.filter(s => period === 'all' || inPeriod(s.date, period)), [notCancelledSales, period]);

  const totals = useMemo(() => {
    const revenue = fSales.reduce((s, x) => s + toBase(x.total_amount, x.currency), 0);
    const spent = fExpenses.reduce((s, x) => s + toBase(x.amount, x.currency), 0);
    return { revenue, spent, profit: revenue - spent };
  }, [fSales, fExpenses, rates, currency]);

  // Variación vs. período anterior — solo tiene sentido con un período
  // acotado (no con "Todo") y solo si el período anterior tuvo algo de
  // actividad real; si no, no se muestra nada en vez de inventar un +100%.
  const { prevRevenue, prevSpent, hasPrevData } = useMemo(() => {
    if (period === 'all') return { prevRevenue: 0, prevSpent: 0, hasPrevData: false };
    const convertedSales = notCancelledSales.map(s => ({ date: s.date, amount: toBase(s.total_amount, s.currency) }));
    const convertedExpenses = expenses.map(e => ({ expense_date: e.expense_date, amount: toBase(e.amount, e.currency) }));
    const pRevenue = previousPeriodAmount(convertedSales, 'date', 'amount', period);
    const pSpent = previousPeriodAmount(convertedExpenses, 'expense_date', 'amount', period);
    return { prevRevenue: pRevenue, prevSpent: pSpent, hasPrevData: pRevenue !== 0 || pSpent !== 0 };
  }, [notCancelledSales, expenses, period, rates, currency]);

  // Sparklines de los KPI: últimos 14 días reales, independiente del
  // selector de período de arriba — un vistazo rápido, no un gráfico
  // filtrado (mismo criterio que las stat cards del Dashboard).
  const revenueTrail = useMemo(() => buildTrailingValues(notCancelledSales, 'date', s => toBase(s.total_amount, s.currency)), [notCancelledSales, rates, currency]);
  const spentTrail = useMemo(() => buildTrailingValues(expenses, 'expense_date', e => toBase(e.amount, e.currency)), [expenses, rates, currency]);
  const profitTrail = useMemo(() => revenueTrail.map((v, i) => v - (spentTrail[i] || 0)), [revenueTrail, spentTrail]);

  const byCategory = useMemo(() => {
    const map = {};
    fExpenses.forEach(e => {
      const key = e.category || 'Otro';
      map[key] = (map[key] || 0) + toBase(e.amount, e.currency);
    });
    return Object.entries(map)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [fExpenses, rates, currency]);

  const maxCategoryAmount = byCategory[0]?.amount || 1;
  const topCategory = byCategory[0];
  const topCategoryPct = topCategory && totals.spent > 0 ? Math.round((topCategory.amount / totals.spent) * 100) : 0;

  // Categorías disponibles para el filtro: las fijas + cualquier
  // categoría "Otro" ya cargada por el usuario, sin repetir.
  const categoryOptions = useMemo(() => {
    const known = EXPENSE_CATEGORIES.map(c => c.value);
    const extra = [...new Set(fExpenses.map(e => e.category).filter(c => c && !known.includes(c)))];
    return [...known, ...extra];
  }, [fExpenses]);

  const displayExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = fExpenses.filter(e => {
      if (filterCategory !== 'all' && (e.category || 'Otro') !== filterCategory) return false;
      if (filterStatus !== 'all' && (e.status || 'Pagado') !== filterStatus) return false;
      if (filterType === 'recurring' && !e.recurring_expense_id) return false;
      if (filterType === 'extra' && e.recurring_expense_id) return false;
      if (q && !`${e.description || ''} ${e.category || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'date-asc') return new Date(a.expense_date) - new Date(b.expense_date);
      if (sortBy === 'amount-desc') return toBase(b.amount, b.currency) - toBase(a.amount, a.currency);
      if (sortBy === 'amount-asc') return toBase(a.amount, a.currency) - toBase(b.amount, b.currency);
      return new Date(b.expense_date) - new Date(a.expense_date);
    });
  }, [fExpenses, search, filterCategory, filterStatus, filterType, sortBy, rates, currency]);

  // Agrupados por categoría, con el total de cada grupo — el orden de
  // los grupos sigue el mismo criterio que "En qué gastaste más" (el que
  // más concentra, primero), el orden de las filas adentro de cada grupo
  // sigue el sort elegido.
  const groupedExpenses = useMemo(() => {
    const map = {};
    displayExpenses.forEach(e => {
      const key = e.category || 'Otro';
      if (!map[key]) map[key] = { category: key, items: [], total: 0 };
      map[key].items.push(e);
      map[key].total += toBase(e.amount, e.currency);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [displayExpenses, rates, currency]);

  const toggleStatus = (e) => mutations.update.mutate({ id: e.id, status: (e.status || 'Pagado') === 'Pagado' ? 'Pendiente' : 'Pagado' });

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await mutations.remove.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const loading = loadingExpenses || loadingSales || loadingRecurring;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Receipt className="w-6 h-6 sm:w-7 sm:h-7 text-primary" /> Costos
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Controlá y analizá tus gastos para hacer crecer tu negocio.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-secondary rounded-xl p-1">
            {PERIOD_OPTIONS.map(p => (
              <button key={p.value} onClick={() => setPeriod(p.value)}
                className={cn('px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  period === p.value ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                {p.label}
              </button>
            ))}
          </div>
          <button onClick={() => setForm({})}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90">
            <Plus className="w-4 h-4" /> Nuevo gasto
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
        <KpiCard label="Ganancia real" value={formatCurrency(totals.profit, currency)}
          icon={totals.profit >= 0 ? TrendingUp : TrendingDown} accent={totals.profit >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))'}
          sublabel="Ventas menos gastos operativos" sparkline={profitTrail}
          variation={hasPrevData ? variation(totals.profit, prevRevenue - prevSpent) : undefined} />
        <KpiCard label="Ingresos" value={formatCurrency(totals.revenue, currency)} icon={Wallet} accent="hsl(var(--primary))"
          sparkline={revenueTrail} variation={hasPrevData && prevRevenue !== 0 ? variation(totals.revenue, prevRevenue) : undefined} />
        <KpiCard label="Gastos" value={formatCurrency(totals.spent, currency)} icon={Receipt} accent="hsl(var(--destructive))"
          sparkline={spentTrail} variation={hasPrevData && prevSpent !== 0 ? variation(totals.spent, prevSpent) : undefined} />
      </div>

      {byCategory.length > 0 && (
        <div className="bg-card rounded-2xl border border-border card-shadow p-4 sm:p-5 mb-6">
          <p className="text-sm font-semibold mb-4">En qué gastaste más</p>
          <div className="flex flex-col lg:flex-row items-center gap-6">
            <div className="flex-1 w-full space-y-2.5">
              {byCategory.map(c => {
                const style = categoryStyle(c.category);
                const Icon = style.icon;
                const pct = totals.spent > 0 ? Math.round((c.amount / totals.spent) * 100) : 0;
                return (
                  <div key={c.category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" style={{ color: style.color }} /> {c.category}</span>
                      <span className="text-muted-foreground">{formatCurrency(c.amount, currency)} · {pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(4, (c.amount / maxCategoryAmount) * 100)}%`, background: style.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
            {topCategory && <TopCategoryRing category={topCategory.category} pct={topCategoryPct} color={categoryStyle(topCategory.category).color} />}
          </div>
        </div>
      )}

      <div className="bg-card rounded-2xl border border-border card-shadow p-4 sm:p-5 mb-6">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <p className="text-sm font-semibold flex items-center gap-1.5"><Repeat className="w-4 h-4 text-primary" /> Gastos recurrentes</p>
          <button onClick={() => setRecurringForm({})}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-input hover:bg-accent">
            <Plus className="w-3.5 h-3.5" /> Programar gasto
          </button>
        </div>

        {pendingRecurring.length > 0 && (
          <div className="flex items-center justify-between gap-3 flex-wrap bg-warning/10 text-warning rounded-xl px-3.5 py-2.5 mb-3">
            <p className="text-xs font-medium flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4" /> Tenés {pendingRecurring.length} gasto{pendingRecurring.length > 1 ? 's' : ''} recurrente{pendingRecurring.length > 1 ? 's' : ''} sin cargar este mes.
            </p>
            <button onClick={generatePending} disabled={generating}
              className="px-3 py-1.5 rounded-lg bg-warning text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 shrink-0">
              {generating ? 'Cargando…' : 'Cargar ahora'}
            </button>
          </div>
        )}

        {recurring.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">Sin gastos programados. Usalo para alquiler, luz, sueldos u otro costo que se repite todos los meses.</p>
        ) : (
          <div className="space-y-2">
            {recurring.map(r => {
              const style = categoryStyle(r.category);
              const isPending = pendingRecurring.some(p => p.id === r.id);
              return (
                <div key={r.id} className={cn('flex items-center gap-2.5 flex-wrap rounded-xl border border-border p-2.5', r.is_active === false && 'opacity-50')}>
                  <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: style.color + '1a', color: style.color }}>
                    <style.icon className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-[120px]">
                    <p className="text-sm font-medium">{r.description || r.category}</p>
                    <p className="text-xs text-muted-foreground">{r.category} · Día {r.day_of_month} de cada mes{isPending && r.is_active !== false ? ' · pendiente este mes' : ''}</p>
                  </div>
                  <p className="font-semibold text-sm shrink-0">{formatCurrency(r.amount, r.currency || currency)}</p>
                  <button onClick={() => recurringMutations.update.mutate({ id: r.id, is_active: r.is_active === false })}
                    title={r.is_active === false ? 'Reactivar' : 'Pausar'}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0">
                    {r.is_active === false ? <Power className="w-4 h-4 text-muted-foreground" /> : <PowerOff className="w-4 h-4 text-muted-foreground" />}
                  </button>
                  <button onClick={() => setRecurringForm(r)} title="Editar monto u otros datos"
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0">
                    <Pencil className="w-4 h-4 text-muted-foreground" />
                  </button>
                  <button onClick={() => recurringMutations.remove.mutate(r.id)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-destructive/10 shrink-0">
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-card rounded-2xl border border-border card-shadow overflow-hidden mb-6">
        <div className="p-4 sm:p-5 border-b border-border">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <p className="text-sm font-semibold">Gastos recientes</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por detalle o categoría…"
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <button onClick={() => setShowFilters(v => !v)}
              className={cn('inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border shrink-0 transition-colors',
                showFilters || hasActiveFilters ? 'border-primary/40 text-primary bg-primary/5' : 'border-input hover:bg-accent')}>
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filtros{hasActiveFilters && ' •'}
            </button>
          </div>
          {/* Los selects de categoría/estado/tipo/orden se esconden detrás de
              este botón, en vez de ocupar una fila fija siempre visible —
              la búsqueda cubre el caso más común, esto queda para cuando
              hace falta algo más puntual. */}
          {showFilters && (
            <div className="flex items-center gap-2 flex-wrap mt-2 pt-2 border-t border-border">
              <StyledSelect value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
                className="px-2.5 py-1.5 h-auto rounded-lg border border-input bg-background text-xs">
                <option value="all">Todas las categorías</option>
                {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
              </StyledSelect>
              <StyledSelect value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="px-2.5 py-1.5 h-auto rounded-lg border border-input bg-background text-xs">
                <option value="all">Todos los estados</option>
                <option value="Pagado">Pagado</option>
                <option value="Pendiente">Pendiente</option>
              </StyledSelect>
              <StyledSelect value={filterType} onChange={e => setFilterType(e.target.value)}
                className="px-2.5 py-1.5 h-auto rounded-lg border border-input bg-background text-xs">
                <option value="all">Recurrentes y extraordinarios</option>
                <option value="recurring">Solo recurrentes</option>
                <option value="extra">Solo extraordinarios</option>
              </StyledSelect>
              <StyledSelect value={sortBy} onChange={e => setSortBy(e.target.value)}
                className="px-2.5 py-1.5 h-auto rounded-lg border border-input bg-background text-xs ml-auto">
                <option value="date-desc">Más recientes primero</option>
                <option value="date-asc">Más antiguos primero</option>
                <option value="amount-desc">Mayor monto primero</option>
                <option value="amount-asc">Menor monto primero</option>
              </StyledSelect>
            </div>
          )}
        </div>

        {loading ? (
          <div className="text-center py-16 text-muted-foreground">Cargando…</div>
        ) : groupedExpenses.length === 0 ? (
          <div className="p-4 sm:p-5">
            {fExpenses.length > 0 ? (
              <EmptyState icon={ListFilter} title="Sin gastos que coincidan" subtitle="Probá cambiar los filtros de categoría, estado o tipo." />
            ) : (
              <EmptyState icon={Receipt} title="Sin gastos en este período" subtitle="Registrá tu primer gasto para empezar a ver la ganancia real." />
            )}
          </div>
        ) : (
          <div>
            {groupedExpenses.map(group => {
              const style = categoryStyle(group.category);
              const Icon = style.icon;
              const collapsed = collapsedCategories.has(group.category);
              return (
                <div key={group.category} className="border-b border-border last:border-0">
                  <button onClick={() => toggleCategoryCollapse(group.category)}
                    className="w-full flex items-center justify-between gap-3 p-4 hover:bg-accent/40 transition-colors text-left">
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: style.color + '1a', color: style.color }}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="font-semibold text-sm truncate">{group.category}</span>
                      <Badge>{group.items.length} gasto{group.items.length === 1 ? '' : 's'}</Badge>
                    </span>
                    <span className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-sm">{formatCurrency(group.total, currency)}</span>
                      <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', !collapsed && 'rotate-180')} />
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="px-4 pb-3 space-y-2">
                      {group.items.map(e => (
                        <div key={e.id} className="rounded-xl border border-border p-3 flex items-center gap-3 flex-wrap">
                          <div className="flex-1 min-w-[140px]">
                            <p className="text-sm">{e.description || 'Sin detalle'}</p>
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              {formatDate(e.expense_date)}
                              {e.recurring_expense_id && <Badge variant="violet" className="py-0">Recurrente</Badge>}
                            </p>
                          </div>
                          <p className="font-semibold text-sm shrink-0">{formatCurrency(e.amount, e.currency || currency)}</p>
                          <StatusBadge status={e.status} onClick={() => toggleStatus(e)} />
                          <button onClick={() => setForm(e)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0">
                            <Pencil className="w-4 h-4 text-muted-foreground" />
                          </button>
                          <button onClick={() => setDeleteTarget(e)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-destructive/10 shrink-0">
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="p-4 flex items-center gap-2 bg-secondary/30">
              <Info className="w-4 h-4 text-muted-foreground shrink-0" />
              <p className="text-sm">Total de gastos del período: <span className="font-bold">{formatCurrency(totals.spent, currency)}</span></p>
            </div>
          </div>
        )}
      </div>

      <ExpenseFormModal form={form} onClose={() => setForm(null)} mutations={mutations} />
      <RecurringExpenseFormModal form={recurringForm} onClose={() => setRecurringForm(null)} mutations={recurringMutations} />

      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="¿Eliminar gasto?" size="sm"
        footer={<>
          <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-accent">Cancelar</button>
          <button onClick={confirmDelete} className="px-4 py-2 rounded-xl bg-destructive text-white text-sm font-medium hover:opacity-90">Eliminar</button>
        </>}>
        <p className="text-sm text-muted-foreground">Se va a eliminar este gasto.</p>
      </Modal>
    </div>
  );
}

function ExpenseFormModal({ form, onClose, mutations }) {
  const [category, setCategory] = useState(null);
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [status, setStatus] = useState('Pagado');

  React.useEffect(() => {
    if (!form) return;
    const isKnown = EXPENSE_CATEGORIES.some(c => c.value === form.category);
    setCategory(form.category ? (isKnown ? form.category : 'custom') : null);
    setCustomCategory(isKnown ? '' : (form.category || ''));
    setDescription(form.description || '');
    setAmount(form.amount ?? '');
    setExpenseDate(form.expense_date || new Date().toISOString().slice(0, 10));
    setStatus(form.status || 'Pagado');
  }, [form]);

  if (!form) return null;
  const isEdit = !!form.id;
  const isCustom = category === 'custom';
  const finalCategory = isCustom ? customCategory.trim() : (category || '');

  const save = async () => {
    if (!finalCategory || !amount) return;
    const payload = { category: finalCategory, description: description.trim(), amount: Number(amount) || 0, expense_date: expenseDate, status };
    if (isEdit) await mutations.update.mutateAsync({ id: form.id, ...payload });
    else await mutations.create.mutateAsync(payload);
    onClose();
  };

  return (
    <Modal open={!!form} onClose={onClose} title={isEdit ? 'Editar gasto' : 'Nuevo gasto'}
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-accent">Cancelar</button>
        <button onClick={save} disabled={!finalCategory || !amount} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">Guardar</button>
      </>}>
      <div className="space-y-3">
        <CategoryPicker category={category} onCategory={setCategory} customCategory={customCategory} onCustomCategory={setCustomCategory} />
        <StatusPicker status={status} onStatus={setStatus} />
        <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalle (opcional)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Monto"
            className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
          <input type="date" value={expenseDate} onChange={e => setExpenseDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
      </div>
    </Modal>
  );
}

// Plantilla de gasto mensual: categoría, monto (el que se actualiza
// cuando cambia el precio — alquiler que sube, etc.) y qué día del mes
// corresponde. No genera el gasto real solo, eso lo dispara el botón
// "Cargar ahora" del banner cuando corresponde.
function RecurringExpenseFormModal({ form, onClose, mutations }) {
  const [category, setCategory] = useState(null);
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('1');

  React.useEffect(() => {
    if (!form) return;
    const isKnown = EXPENSE_CATEGORIES.some(c => c.value === form.category);
    setCategory(form.category ? (isKnown ? form.category : 'custom') : null);
    setCustomCategory(isKnown ? '' : (form.category || ''));
    setDescription(form.description || '');
    setAmount(form.amount ?? '');
    setDayOfMonth(String(form.day_of_month || 1));
  }, [form]);

  if (!form) return null;
  const isEdit = !!form.id;
  const isCustom = category === 'custom';
  const finalCategory = isCustom ? customCategory.trim() : (category || '');

  const save = async () => {
    if (!finalCategory || !amount) return;
    const payload = {
      category: finalCategory, description: description.trim(), amount: Number(amount) || 0,
      day_of_month: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
    };
    if (isEdit) await mutations.update.mutateAsync({ id: form.id, ...payload });
    else await mutations.create.mutateAsync(payload);
    onClose();
  };

  return (
    <Modal open={!!form} onClose={onClose} title={isEdit ? 'Editar gasto recurrente' : 'Programar gasto mensual'}
      subtitle={isEdit ? 'Si el precio cambió, actualizalo acá — no afecta los gastos de meses anteriores.' : undefined}
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-accent">Cancelar</button>
        <button onClick={save} disabled={!finalCategory || !amount} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">Guardar</button>
      </>}>
      <div className="space-y-3">
        <CategoryPicker category={category} onCategory={setCategory} customCategory={customCategory} onCustomCategory={setCustomCategory} />
        <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalle (opcional)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Monto mensual"
            className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
          <div>
            <input type="number" min={1} max={28} value={dayOfMonth} onChange={e => setDayOfMonth(e.target.value)} placeholder="Día del mes"
              className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
            <p className="text-[11px] text-muted-foreground mt-1">Día 1-28</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
