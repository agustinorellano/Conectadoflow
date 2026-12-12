import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, MapPin, MessageCircle, ShoppingBag, Wrench, Navigation, PartyPopper, Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { formatCurrency, DELIVERY_STATUS_STEPS, buildWhatsAppUrl } from '@/lib/flowUtils';
import { cn } from '@/lib/utils';

// Un ícono propio por cada paso — no un check genérico — así se entiende de
// un vistazo en qué situación concreta está el pedido, no solo "listo o no".
const STEP_ICONS = { 'Pedido recibido': ShoppingBag, 'Preparando': Wrench, 'En camino': Navigation, 'Entregado': PartyPopper };

// Página pública (sin login) — lo que ve el cliente al abrir el link de
// seguimiento de su pedido. Solo lectura: pasos de entrega, items, totales
// y un mapa estático (sin tracking en vivo) de la dirección cargada.
// Con la marca de la organización (logo/color), no la de Conectado Flow —
// el cliente final nunca vio ni tiene por qué saber qué CRM usa su vendedor.
export default function OrderPublicStatus() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.publicOrder.getStatus(token)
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

  const { order, companyName, logoUrl, primaryColor, contactPhone, pin } = data;
  const accent = primaryColor || '#465BE8';
  const stepIndex = Math.max(0, DELIVERY_STATUS_STEPS.indexOf(order.delivery_status));
  const firstName = order.client_name?.split(' ')[0] || '';
  const whatsappUrl = contactPhone ? buildWhatsAppUrl(contactPhone, `Hola! Te escribo por el pedido ${order.number || ''}.`) : null;

  return (
    <div className="min-h-screen bg-secondary/30 p-4 sm:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
          ) : (
            <span className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-lg shrink-0" style={{ background: accent }}>
              {companyName.charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <p className="text-sm text-muted-foreground">{companyName}</p>
            <h1 className="text-xl font-bold tracking-tight">¡Hola{firstName ? ` ${firstName}` : ''}! Así va tu pedido</h1>
          </div>
        </div>

        {/* Pasos de entrega — tres filas (ícono de la situación / círculo de
            progreso con la línea conectora / etiqueta), cada una con el
            mismo patrón de flex-1 (columna, línea, columna, línea…) para
            que las tres alineen por columna sin depender de un margen
            negativo ajustado a mano. */}
        <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 mb-6 overflow-x-auto">
          <p className="text-xs text-muted-foreground mb-4">Pedido {order.number} · {order.client_name}</p>

          <div className="flex items-center min-w-[480px] mb-1.5">
            {DELIVERY_STATUS_STEPS.map((step, i) => {
              const StepIcon = STEP_ICONS[step] || ShoppingBag;
              return (
                <React.Fragment key={`${step}-icon`}>
                  <div className="flex-1 flex justify-center">
                    <StepIcon className="w-5 h-5" style={{ color: i <= stepIndex ? accent : 'hsl(var(--muted-foreground))' }} />
                  </div>
                  {i < DELIVERY_STATUS_STEPS.length - 1 && <div className="flex-1" />}
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center min-w-[480px]">
            {DELIVERY_STATUS_STEPS.map((step, i) => (
              <React.Fragment key={`${step}-circle`}>
                <div className="flex-1 flex justify-center">
                  <span className={cn('w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors',
                    i > stepIndex && 'bg-secondary text-muted-foreground border border-border')}
                    style={i <= stepIndex ? { background: accent, color: '#fff' } : undefined}>
                    {i < stepIndex ? <Check className="w-4 h-4" /> : i + 1}
                  </span>
                </div>
                {i < DELIVERY_STATUS_STEPS.length - 1 && (
                  <div className={cn('h-0.5 flex-1', i >= stepIndex && 'bg-border')} style={i < stepIndex ? { background: accent } : undefined} />
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="flex items-start min-w-[480px] mt-2">
            {DELIVERY_STATUS_STEPS.map((step, i) => (
              <React.Fragment key={`${step}-label`}>
                <p className={cn('flex-1 text-xs font-medium text-center', i <= stepIndex ? 'text-foreground' : 'text-muted-foreground')}>{step}</p>
                {i < DELIVERY_STATUS_STEPS.length - 1 && <div className="flex-1" />}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Dirección + mapa */}
        {order.delivery_address && (
          <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 mb-6">
            <p className="text-sm font-semibold mb-2 flex items-center gap-1.5"><MapPin className="w-4 h-4" style={{ color: accent }} /> Dirección de entrega</p>
            <p className="text-sm text-muted-foreground mb-3">{order.delivery_address}</p>
            {pin ? (
              <div className="rounded-xl overflow-hidden border border-border h-48">
                <iframe
                  title="Mapa de entrega"
                  className="w-full h-full"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${pin.lon - 0.01}%2C${pin.lat - 0.01}%2C${pin.lon + 0.01}%2C${pin.lat + 0.01}&layer=mapnik&marker=${pin.lat}%2C${pin.lon}`}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No se pudo ubicar esta dirección en el mapa.</p>
            )}
          </div>
        )}

        {/* Items y totales */}
        <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 mb-6">
          <p className="text-sm font-semibold mb-3">Detalle del pedido</p>
          <div className="space-y-1.5 mb-3">
            {(order.items || []).map((it, i) => (
              <div key={i} className="flex items-center justify-between text-sm py-1.5 border-b border-border/50">
                <span className="flex-1">{it.description} <span className="text-muted-foreground">× {it.quantity}</span></span>
                <span className="font-medium">{formatCurrency(it.subtotal || (it.unit_price * it.quantity), order.currency)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-sm">
            {order.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Descuento</span><span>-{formatCurrency(order.discount, order.currency)}</span></div>}
            {order.tax > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Impuestos</span><span>{formatCurrency(order.tax, order.currency)}</span></div>}
            <div className="flex justify-between font-bold pt-1"><span>Total</span><span>{formatCurrency(order.total_amount, order.currency)}</span></div>
            {order.balance > 0 && <div className="flex justify-between text-warning"><span>Saldo pendiente</span><span>{formatCurrency(order.balance, order.currency)}</span></div>}
          </div>
        </div>

        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noreferrer"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#25D366] text-white text-sm font-semibold hover:opacity-90 transition-opacity mb-6">
            <MessageCircle className="w-4 h-4" /> ¿Dudas? Escribinos por WhatsApp
          </a>
        )}

        <p className="text-xs text-muted-foreground text-center">Vista de solo lectura, generada por {companyName}.</p>
      </div>
    </div>
  );
}
