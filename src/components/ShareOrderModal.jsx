import React, { useState } from 'react';
import { Copy, Check, RefreshCw, Ban } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import Modal from '@/components/Modal';

// El link no usa el id de la venta sino un token propio (share_token) —
// regenerarlo/revocarlo no toca el registro de la venta, y nadie puede
// adivinar el link de otro pedido a partir de este. Mismo patrón que
// ShareSupplierModal en SupplierDetail.jsx.
export default function ShareOrderModal({ open, onClose, sale, onShared }) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!open || !sale) return null;

  const url = sale.share_token ? `${window.location.origin}/pedido/${sale.share_token}` : null;

  const generate = async () => {
    setSaving(true);
    try {
      await base44.entities.Sale.update(sale.id, { share_token: crypto.randomUUID() });
      onShared();
    } finally { setSaving(false); }
  };

  const revoke = async () => {
    setSaving(true);
    try {
      await base44.entities.Sale.update(sale.id, { share_token: null });
      onShared();
      setCopied(false);
    } finally { setSaving(false); }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Compartir seguimiento — ${sale.number || sale.client_name}`}
      subtitle="Un link de solo lectura con el estado de la entrega, los items y el total — sin login, sin ver nada más de tu CRM."
      footer={<button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-accent">Cerrar</button>}>
      {url ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 p-2.5 rounded-xl border border-border bg-secondary/40">
            <p className="flex-1 text-sm font-mono truncate">{url}</p>
            <button onClick={copy} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0" title="Copiar">
              {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4 text-muted-foreground" />}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={generate} disabled={saving} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-accent disabled:opacity-50">
              <RefreshCw className="w-3.5 h-3.5" /> Regenerar link
            </button>
            <button onClick={revoke} disabled={saving} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-destructive/30 text-destructive text-xs font-medium hover:bg-destructive/10 disabled:opacity-50">
              <Ban className="w-3.5 h-3.5" /> Dejar de compartir
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Regenerar invalida el link anterior — si ya lo mandaste y se filtró, es la forma de cortarlo.</p>
        </div>
      ) : (
        <button onClick={generate} disabled={saving} className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">
          {saving ? 'Generando…' : 'Generar link'}
        </button>
      )}
    </Modal>
  );
}
