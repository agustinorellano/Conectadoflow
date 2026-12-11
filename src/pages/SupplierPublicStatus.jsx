import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Clock, PackageCheck, AlertTriangle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { formatCurrency, formatDate } from '@/lib/flowUtils';
import { cn } from '@/lib/utils';

const PAYMENT_STATUS_STYLES = { Pendiente: 'bg-destructive/10 text-destructive', Parcial: 'bg-warning/15 text-warning', Pagado: 'bg-success/15 text-success' };

// Página pública (sin login) — lo que ve el proveedor al abrir el link que
// le compartió el admin desde la ficha del proveedor. Solo lectura, solo
// sus propios pedidos con esta organización; nada más del CRM.
export default function SupplierPublicStatus() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.publicSupplier.getStatus(token)
      .then(setData)
      .catch(e => setError(e.message || 'No se pudo cargar la información'))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Cargando…</div>;

  if (error) return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-sm text-center">
        <AlertTriangle className="w-10 h-10 text-destructive mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    </div>
  );

  const { supplier, companyName, orders, totals } = data;
  const currency = orders[0]?.currency || 'ARS';

  return (
    <div className="min-h-screen bg-secondary/30 p-4 sm:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <img src="/logo.png" alt="" className="w-9 h-9 rounded-lg shrink-0" />
          <div>
            <p className="text-sm text-muted-foreground">{companyName}</p>
            <h1 className="text-xl font-bold tracking-tight">Estado con {supplier.name}</h1>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-card rounded-2xl border border-border p-4">
            <p className="text-xs text-muted-foreground">Pedido</p>
            <p className="text-lg font-bold">{formatCurrency(totals.ordered, currency)}</p>
          </div>
          <div className="bg-card rounded-2xl border border-border p-4">
            <p className="text-xs text-muted-foreground">Pagado</p>
            <p className="text-lg font-bold text-success">{formatCurrency(totals.paid, currency)}</p>
          </div>
          <div className="bg-card rounded-2xl border border-border p-4">
            <p className="text-xs text-muted-foreground">Pendiente</p>
            <p className="text-lg font-bold text-warning">{formatCurrency(totals.pending, currency)}</p>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-8 text-center text-muted-foreground text-sm">
            Todavía no hay pedidos registrados.
          </div>
        ) : (
          <div className="space-y-2.5">
            {orders.map((o, i) => (
              <div key={i} className="bg-card rounded-2xl border border-border p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
                  <p className="font-medium text-sm">{o.description}</p>
                  <p className="font-bold text-sm shrink-0">{formatCurrency(o.amount, o.currency)}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground mb-2.5">
                  <span>Pedido: {formatDate(o.order_date)}</span>
                  {o.expected_date && <span>· Estimado: {formatDate(o.expected_date)}</span>}
                  {o.tracking_info && <span>· Envío: {o.tracking_info}</span>}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn('inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium', o.status === 'Recibido' ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>
                    {o.status === 'Recibido' ? <PackageCheck className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />} {o.status}
                  </span>
                  <span className={cn('px-3 py-1 rounded-full text-xs font-medium', PAYMENT_STATUS_STYLES[o.payment_status])}>
                    {o.payment_status === 'Pendiente' ? 'Pago pendiente' : o.payment_status === 'Parcial' ? 'Pago parcial' : 'Pagado'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-xs text-muted-foreground text-center mt-6">Vista de solo lectura — generada por {companyName} en Conectado Flow.</p>
      </div>
    </div>
  );
}
