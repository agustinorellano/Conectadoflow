import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Plus, Upload, Download } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useEntityList } from '@/lib/useEntityQuery';
import Modal from '@/components/Modal';
import Badge from '@/components/Badge';
import { formatDate } from '@/lib/flowUtils';
import { StyledSelect } from '@/components/ui/styled-select';

const DOC_TYPES = ['Factura', 'Presupuesto', 'Orden de compra', 'Contrato', 'Comprobante', 'Otro'];
const TYPE_VARIANT = { Factura: 'primary', Presupuesto: 'amber', Contrato: 'violet', 'Orden de compra': 'cyan', Comprobante: 'success', Otro: 'muted' };

// Archivos que el usuario sube tal cual (factura del proveedor, comprobante
// escaneado, etc.) — distinto de "Documentos" (el botón de arriba, que
// GENERA una factura/presupuesto desde una plantilla). Antes esto vivía en
// una página global "/documentos" con un selector de cliente; ahora que
// casi siempre un archivo subido es de un cliente puntual, vive acá,
// ya filtrado, sin tener que elegir el cliente de nuevo.
export default function ClientFilesSection({ client }) {
  const queryClient = useQueryClient();
  const { data: files = [], isLoading: loading } = useEntityList('Document', { filter: { client_id: client.id }, sort: '-created_date' });
  const [showForm, setShowForm] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['Document'] });

  return (
    <div className="bg-card rounded-2xl border border-border card-shadow p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold">Archivos</h2>
        <button onClick={() => setShowForm(true)} className="text-sm text-primary font-medium inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Subir</button>
      </div>
      {loading ? (
        <p className="text-sm text-muted-foreground py-3 text-center">Cargando…</p>
      ) : files.length === 0 ? (
        <p className="text-sm text-muted-foreground py-3 text-center">Sin archivos subidos — facturas de proveedor, comprobantes, lo que necesites guardar.</p>
      ) : (
        <div className="space-y-2">
          <AnimatePresence>
            {files.map(d => (
              <motion.div key={d.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-border">
                <span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{d.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant={TYPE_VARIANT[d.type] || 'muted'}>{d.type}</Badge>
                    {d.date && <span className="text-xs text-muted-foreground">{formatDate(d.date)}</span>}
                  </div>
                </div>
                {d.file_uri && <FileDownloadButton doc={d} />}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      <UploadFileModal open={showForm} onClose={() => setShowForm(false)} onSaved={invalidate} client={client} />
    </div>
  );
}

function FileDownloadButton({ doc }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const get = async () => {
    setLoading(true);
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: doc.file_uri });
      setUrl(signed_url);
      window.open(signed_url, '_blank');
    } finally { setLoading(false); }
  };
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0" title="Descargar">
      <Download className="w-4 h-4 text-muted-foreground" />
    </a>
  ) : (
    <button onClick={get} disabled={loading} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-accent shrink-0 disabled:opacity-50" title="Descargar">
      <Download className="w-4 h-4 text-muted-foreground" />
    </button>
  );
}

function UploadFileModal({ open, onClose, onSaved, client }) {
  const [name, setName] = useState('');
  const [type, setType] = useState(DOC_TYPES[0]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const reset = () => { setName(''); setType(DOC_TYPES[0]); setDate(new Date().toISOString().slice(0, 10)); setFile(null); };

  const save = async () => {
    if (!file || !name) return;
    setSaving(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      await base44.entities.Document.create({ name, type, date, client_id: client.id, client_name: client.name, file_uri });
      onSaved();
      onClose();
      reset();
    } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Subir archivo — ${client.name}`}
      footer={<>
        <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-accent">Cancelar</button>
        <button onClick={save} disabled={saving || !file || !name} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">{saving ? 'Subiendo…' : 'Subir'}</button>
      </>}>
      <div className="space-y-3">
        <div>
          <label className="text-sm font-medium mb-1.5 block">Nombre *</label>
          <input value={name} onChange={e => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Tipo</label>
            <StyledSelect value={type} onChange={e => setType(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm">
              {DOC_TYPES.map(t => <option key={t}>{t}</option>)}
            </StyledSelect>
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Fecha</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-input bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
        </div>
        <div>
          <label className="text-sm font-medium mb-1.5 block">Archivo (PDF, JPG, PNG)</label>
          <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-border hover:border-primary/50 cursor-pointer transition-colors">
            <Upload className="w-6 h-6 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">{file ? file.name : 'Hacé clic para seleccionar'}</span>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={e => setFile(e.target.files[0])} />
          </label>
        </div>
      </div>
    </Modal>
  );
}
