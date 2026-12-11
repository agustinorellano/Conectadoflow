import React, { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, LineChart, Line, CartesianGrid } from 'recharts';
import { TrendingUp, Users, Target, DollarSign, Wallet, Activity, Repeat, UserX, Lightbulb, Building2, FileDown, Clock } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useData } from '@/lib/DataContext';
import { formatCurrency, formatDate, inPeriod, LEAD_SOURCES, stageColor } from '@/lib/flowUtils';
import DateRangePicker from '@/components/DateRangePicker';

const COLORS = ['#465BE8','#22c55e','#f59e0b','#8b5cf6','#0ea5e9','#f97316','#ec4899','#14b8a6','#64748b','#a855f7'];

const ENTITY_KEYS = ['Sale', 'Lead', 'Client', 'Payment', 'Opportunity'];

const PERIOD_LABELS = { month: 'este mes', '3m': 'últimos 3 meses', year: 'este año' };

export default function Analytics() {
  const { config } = useData();
  const [period, setPeriod] = useState('year');
  const currency = config?.currency || 'ARS';

  // Cached per-entity like Dashboard — leaving Analytics and coming back
  // reuses this instead of re-fetching 5 full tables.
  const results = useQueries({
    queries: ENTITY_KEYS.map((name) => ({
      queryKey: [name, 'list', { filter: undefined, sort: undefined, limit: undefined }],
      queryFn: () => base44.entities[name].list().catch(() => []),
    })),
  });
  const loading = results.some(r => r.isLoading);
  const resultData = results.map(r => r.data || []);
  const data = useMemo(() => {
    const [sales, leads, clients, payments, opportunities] = resultData;
    return { sales, leads, clients, payments, opportunities };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resultData);

  const stats = useMemo(() => {
    const periodSales = data.sales.filter(s => s.status !== 'Cancelada' && inPeriod(s.date, period));
    const revenue = periodSales.reduce((s, x) => s + (Number(x.total_amount) || 0), 0);
    const avgTicket = periodSales.length ? revenue / periodSales.length : 0;
    const collected = data.payments.filter(p => p.status === 'Pagado' && inPeriod(p.paid_date || p.due_date, period)).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const pending = data.payments.filter(p => p.status === 'Pendiente' || p.status === 'Parcial').reduce((s, p) => s + (Number(p.amount) || 0), 0);

    // sales by month
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setMonth(d.getMonth() - i);
      const label = d.toLocaleDateString('es-AR', { month: 'short' });
      const monthSales = data.sales.filter(s => {
        const sd = new Date(s.date); return sd.getMonth() === d.getMonth() && sd.getFullYear() === d.getFullYear() && s.status !== 'Cancelada';
      });
      months.push({ name: label, ventas: monthSales.reduce((s, x) => s + (Number(x.total_amount) || 0), 0), cobrado: data.payments.filter(p => { const pd = new Date(p.paid_date || p.due_date); return pd.getMonth() === d.getMonth() && pd.getFullYear() === d.getFullYear() && p.status === 'Pagado'; }).reduce((s, p) => s + (Number(p.amount) || 0), 0) });
    }

    // by source
    const bySource = LEAD_SOURCES.map(src => {
      const leadCount = data.leads.filter(l => l.source === src).length;
      const salesRev = data.sales.filter(s => s.status !== 'Cancelada').reduce((sum, s) => {
        const client = data.clients.find(c => c.id === s.client_id);
        return client?.lead_source === src ? sum + (Number(s.total_amount) || 0) : sum;
      }, 0);
      return { name: src, leads: leadCount, ingresos: salesRev };
    }).filter(x => x.leads > 0 || x.ingresos > 0);

    // pipeline stages
    const stages = ['Nuevo lead','Contactado','Calificado','Reunión','Propuesta','Negociación','Ganado'];
    const pipelineData = stages.map(st => ({
      name: st, value: data.opportunities.filter(o => o.stage === st || (st === 'Ganado' && o.is_won)).length, color: stageColor(st),
    })).filter(x => x.value > 0);

    // weighted value
    const weighted = data.opportunities.filter(o => !o.is_won && !o.is_lost).reduce((s, o) => s + (Number(o.amount) || 0) * (o.probability / 100), 0);
    const potential = data.opportunities.filter(o => !o.is_won && !o.is_lost).reduce((s, o) => s + (Number(o.amount) || 0), 0);

    // Inteligencia comercial: patterns the business owner would otherwise
    // have to notice by eye — who's buying again, who's gone quiet, who's
    // about to (recoverable before they fully churn), and which payment
    // entity concentrates enough volume to be worth a dedicated promo.
    // No AI call needed: it's segmentation + a threshold, computed from
    // data already on hand.
    const byClient = {};
    data.sales.filter(s => s.status !== 'Cancelada' && s.client_id).forEach(s => {
      const bucket = byClient[s.client_id] || (byClient[s.client_id] = []);
      bucket.push(new Date(s.date));
    });
    const now = Date.now();
    const DAY = 86400000;
    const buyers = Object.entries(byClient).map(([clientId, dates]) => {
      const sorted = dates.sort((a, b) => b - a);
      const daysSinceLast = Math.floor((now - sorted[0].getTime()) / DAY);
      return { clientId, purchases: sorted.length, daysSinceLast };
    });
    const recurring = buyers.filter(b => b.purchases >= 2);
    const inactive = buyers.filter(b => b.daysSinceLast > 90);
    const recoverableBuyers = buyers.filter(b => b.daysSinceLast >= 60 && b.daysSinceLast <= 90)
      .sort((a, b) => a.daysSinceLast - b.daysSinceLast);
    const recoverableClients = recoverableBuyers.map(b => data.clients.find(c => c.id === b.clientId)).filter(Boolean);
    const pctRecurring = buyers.length ? (recurring.length / buyers.length) * 100 : 0;
    const pctInactive = buyers.length ? (inactive.length / buyers.length) * 100 : 0;

    const entityCounts = {};
    data.sales.filter(s => s.status !== 'Cancelada' && s.bank_entity).forEach(s => {
      entityCounts[s.bank_entity] = (entityCounts[s.bank_entity] || 0) + 1;
    });
    const entityEntries = Object.entries(entityCounts).sort((a, b) => b[1] - a[1]);
    const totalWithEntity = entityEntries.reduce((s, [, c]) => s + c, 0);
    const topEntity = entityEntries[0] ? { name: entityEntries[0][0], count: entityEntries[0][1], share: (entityEntries[0][1] / totalWithEntity) * 100 } : null;

    // Lo que faltaba cobrar, antes solo en Reportes (ahora fusionado acá) —
    // no depende del período elegido arriba, es "lo próximo a vencer" visto
    // desde hoy.
    const upcoming = data.payments.filter(p => p.status !== 'Pagado' && p.status !== 'Cancelado')
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date)).slice(0, 15);

    const topClients = [...data.clients].sort((a, b) => (b.total_sold || 0) - (a.total_sold || 0)).slice(0, 10);

    return {
      revenue, avgTicket, collected, pending, months, bySource, pipelineData, weighted, potential, upcoming, topClients,
      salesCount: periodSales.length, leadsCount: data.leads.filter(l => inPeriod(l.created_date, period)).length,
      clientsCount: data.clients.filter(c => inPeriod(c.created_date, period)).length,
      pctRecurring, pctInactive, recoverableClients, topEntity, buyersCount: buyers.length,
    };
  }, [data, period]);

  // Exporta el resumen tal cual se está viendo (mismo período elegido
  // arriba) — reemplaza a la página "Reportes" separada, que mostraba
  // básicamente los mismos números en otro formato.
  const exportPDF = () => {
    const doc = new jsPDF();
    const companyName = config?.company_name || 'Conectado Flow';
    const pageWidth = doc.internal.pageSize.getWidth();
    let y = 20;

    doc.setFontSize(18); doc.setFont(undefined, 'bold'); doc.text(companyName, 20, y); y += 8;
    doc.setFontSize(11); doc.setFont(undefined, 'normal'); doc.setTextColor(100);
    doc.text(`Reporte de Analytics — ${PERIOD_LABELS[period] || period}`, 20, y); y += 6;
    doc.text(`Generado: ${new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, 20, y); y += 10;

    doc.setTextColor(0); doc.setFontSize(13); doc.setFont(undefined, 'bold'); doc.text('Resumen', 20, y); y += 7;
    doc.setFontSize(10); doc.setFont(undefined, 'normal');
    [`Facturación: ${formatCurrency(stats.revenue, currency)}`, `Ventas cerradas: ${stats.salesCount}`, `Ticket promedio: ${formatCurrency(stats.avgTicket, currency)}`, `Cobrado: ${formatCurrency(stats.collected, currency)}`, `Pendiente de cobro: ${formatCurrency(stats.pending, currency)}`, `Valor ponderado del pipeline: ${formatCurrency(stats.weighted, currency)}`].forEach(k => { doc.text(k, 20, y); y += 6; });
    y += 4;

    if (stats.topClients.length > 0) {
      doc.setFontSize(13); doc.setFont(undefined, 'bold'); doc.text('Facturación por cliente', 20, y); y += 7;
      doc.setFontSize(9); doc.setFont(undefined, 'bold'); doc.text('Cliente', 20, y); doc.text('Total vendido', 140, y); y += 5;
      doc.setFont(undefined, 'normal');
      stats.topClients.forEach(c => { if (y > 270) { doc.addPage(); y = 20; } doc.text((c.name || '').substring(0, 50), 20, y); doc.text(formatCurrency(c.total_sold || 0, currency), 140, y); y += 5; });
      y += 4;
    }

    if (stats.upcoming.length > 0) {
      if (y > 250) { doc.addPage(); y = 20; }
      doc.setFontSize(13); doc.setFont(undefined, 'bold'); doc.text('Proyección de cobros', 20, y); y += 7;
      doc.setFontSize(9); doc.setFont(undefined, 'bold'); doc.text('Cliente', 20, y); doc.text('Vencimiento', 90, y); doc.text('Monto', 160, y); y += 5;
      doc.setFont(undefined, 'normal');
      stats.upcoming.forEach(p => { if (y > 270) { doc.addPage(); y = 20; } doc.text((p.client_name || '').substring(0, 30), 20, y); doc.text(formatDate(p.due_date), 90, y); doc.text(formatCurrency(p.amount, currency), 160, y); y += 5; });
    }

    const pageCount = doc.internal.pages.length - 1;
    for (let i = 1; i <= pageCount; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(150); doc.text(`Conectado Flow · Página ${i} de ${pageCount}`, pageWidth / 2, 290, { align: 'center' }); }
    doc.save(`analytics_${period}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const exportExcel = () => {
    const rows = data.sales.filter(s => s.status !== 'Cancelada' && inPeriod(s.date, period)).map(s => ({
      'Fecha': formatDate(s.date), 'Cliente': s.client_name || '', 'Vendedor': s.owner_name || '',
      'Producto/Servicio': (s.items || []).map(i => i.description).join(', ') || '',
      'Monto total': s.total_amount || 0, 'Monto cobrado': s.collected_amount || 0, 'Monto pendiente': s.balance || 0,
      'Medio de pago': s.payment_method || '', 'Estado de venta': s.status || '', 'Estado del pago': s.payment_status || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Analytics');
    XLSX.writeFile(wb, `analytics_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (loading) return <div className="p-8 text-center text-muted-foreground">Cargando…</div>;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Análisis completo del negocio</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <DateRangePicker value={period} onChange={setPeriod} presets={[
            { key: 'month', label: 'Este mes' },
            { key: '3m', label: '3 meses' },
            { key: 'year', label: 'Este año' },
          ]} />
          <button onClick={exportExcel} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-success text-white text-sm font-medium hover:opacity-90">
            <FileDown className="w-4 h-4" /> <span className="hidden sm:inline">Excel</span>
          </button>
          <button onClick={exportPDF} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90">
            <FileDown className="w-4 h-4" /> <span className="hidden sm:inline">PDF</span>
          </button>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <StatCard icon={DollarSign} label="Facturación" value={formatCurrency(stats.revenue, currency)} color="#465BE8" />
        <StatCard icon={TrendingUp} label="Ticket promedio" value={formatCurrency(stats.avgTicket, currency)} color="#22c55e" />
        <StatCard icon={Wallet} label="Cobrado" value={formatCurrency(stats.collected, currency)} color="#0ea5e9" />
        <StatCard icon={Target} label="Valor ponderado" value={formatCurrency(stats.weighted, currency)} color="#f59e0b" sublabel={`de ${formatCurrency(stats.potential, currency)} potencial`} />
      </div>

      {/* Sales evolution */}
      <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6 mb-6">
        <h2 className="font-semibold mb-4">Evolución de ventas y cobros</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={stats.months} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} tickFormatter={v => `${(v / 1000000).toFixed(0)}M`} />
            <Tooltip formatter={v => formatCurrency(v, currency)} contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', fontSize: 12 }} />
            <Line type="monotone" dataKey="ventas" stroke="#465BE8" strokeWidth={2.5} dot={{ r: 3 }} name="Vendido" />
            <Line type="monotone" dataKey="cobrado" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 3 }} name="Cobrado" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mb-6">
        {/* By source */}
        <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6">
          <h2 className="font-semibold mb-4">Análisis por fuente</h2>
          {stats.bySource.length === 0 ? <p className="text-sm text-muted-foreground py-8 text-center">Sin datos</p> : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={stats.bySource} layout="vertical" margin={{ left: 10, right: 20 }}>
                <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={80} />
                <Tooltip formatter={v => formatCurrency(v, currency)} contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', fontSize: 12 }} />
                <Bar dataKey="ingresos" fill="#465BE8" radius={[0, 6, 6, 0]} name="Ingresos" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Pipeline distribution */}
        <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6">
          <h2 className="font-semibold mb-4">Distribución del pipeline</h2>
          {stats.pipelineData.length === 0 ? <p className="text-sm text-muted-foreground py-8 text-center">Sin oportunidades</p> : (
            <div className="flex items-center">
              <ResponsiveContainer width="50%" height={200}>
                <PieChart>
                  <Pie data={stats.pipelineData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={80} paddingAngle={2}>
                    {stats.pipelineData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-1.5">
                {stats.pipelineData.map(s => (
                  <div key={s.name} className="flex items-center gap-2 text-sm">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                    <span className="flex-1 truncate">{s.name}</span>
                    <span className="font-medium">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top clients table */}
      <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6 mb-6">
        <h2 className="font-semibold mb-4">Facturación por cliente</h2>
        <div className="space-y-1">
          {[...data.clients].sort((a, b) => (b.total_sold || 0) - (a.total_sold || 0)).slice(0, 8).map((c, i) => (
            <div key={c.id} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0">
              <span className="w-6 text-center text-sm text-muted-foreground">{i + 1}</span>
              <span className="flex-1 text-sm font-medium truncate">{c.name}</span>
              <span className="text-sm font-semibold">{formatCurrency(c.total_sold || 0, currency)}</span>
            </div>
          ))}
          {data.clients.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Sin clientes</p>}
        </div>
      </div>

      {/* Proyección de cobros — antes solo en la página "Reportes" (fusionada acá) */}
      {stats.upcoming.length > 0 && (
        <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6 mb-6">
          <h2 className="font-semibold mb-4 flex items-center gap-2"><Clock className="w-4 h-4" /> Proyección de cobros</h2>
          <div className="space-y-1">
            {stats.upcoming.map((p, i) => (
              <div key={p.id || i} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0">
                <span className="flex-1 text-sm font-medium truncate">{p.client_name}</span>
                <span className="text-xs text-muted-foreground">Vence {formatDate(p.due_date)}</span>
                <span className="text-sm font-semibold">{formatCurrency(p.amount, currency)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inteligencia comercial */}
      {stats.buyersCount > 0 && (
        <div className="bg-card rounded-2xl border border-border card-shadow p-5 sm:p-6">
          <h2 className="font-semibold mb-4">Inteligencia comercial</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            <StatCard icon={Repeat} label="Clientes recurrentes" value={`${stats.pctRecurring.toFixed(0)}%`} color="#22c55e" sublabel="Compraron 2 veces o más" />
            <StatCard icon={UserX} label="Clientes inactivos" value={`${stats.pctInactive.toFixed(0)}%`} color="#ef4444" sublabel="Sin comprar hace +90 días" />
          </div>

          {stats.recoverableClients.length > 0 && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-warning/10 border border-warning/20 mb-3">
              <span className="w-8 h-8 rounded-lg bg-warning/20 text-warning flex items-center justify-center shrink-0">
                <Lightbulb className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  Oportunidad: recuperar {stats.recoverableClients.length} cliente{stats.recoverableClients.length === 1 ? '' : 's'} que compr{stats.recoverableClients.length === 1 ? 'ó' : 'aron'} hace 60–90 días
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {stats.recoverableClients.slice(0, 5).map(c => c.name).join(', ')}{stats.recoverableClients.length > 5 ? '…' : ''}
                </p>
              </div>
            </div>
          )}

          {stats.topEntity && (
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-primary/5 border border-primary/20">
              <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">Entidad predominante: {stats.topEntity.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Participación: {stats.topEntity.share.toFixed(0)}% de las operaciones con tarjeta · Oportunidad: crear una promoción específica con esa entidad.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, sublabel }) {
  return (
    <div className="bg-card rounded-2xl border border-border p-5 card-shadow">
      <div className="flex items-center gap-2 mb-2">
        <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: color + '1a', color }}>
          <Icon className="w-4 h-4" />
        </span>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className="text-xl font-bold">{value}</p>
      {sublabel && <p className="text-xs text-muted-foreground mt-1">{sublabel}</p>}
    </div>
  );
}
