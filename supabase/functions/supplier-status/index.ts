// Conectado Flow — public "estado de situación" pages, no login required.
//
// Two lookups share this one function (the dashboard assigns a function's
// real callable slug at creation time and it can't be changed after, so a
// second function risks the exact same name/slug mismatch that bit us
// with this one — safer to extend what's already deployed and working):
//   - kind 'supplier' (default, for backwards compatibility): a supplier's
//     own orders and balance — see ShareSupplierModal in SupplierDetail.jsx.
//   - kind 'order': a client's own sale — delivery status, address (with a
//     geocoded pin for a static map) and items/totals — see
//     ShareOrderModal in Sales.jsx.
// Both go through the service role key, never through PostgREST with the
// anon key — that would need an RLS policy readable by anyone holding any
// valid-looking id, which risks enumeration. Each token is its own random
// value, not the row's id, so it can be rotated/revoked independently.
//
// Deploy with: supabase functions deploy supplier-status --no-verify-jwt
// (--no-verify-jwt is required: there is no user session calling this).
// No extra secrets needed — SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are
// provided automatically by the Supabase platform.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function admin() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
}

// Free, no API key — Nominatim's usage policy just asks for a descriptive
// User-Agent and no more than ~1 request/second, which a per-order lookup
// like this comfortably stays under. Never throws: a bad/missing address
// just means no map pin, not a broken page.
//
// Argentine addresses often carry a CPA postal code (letter + 4 digits +
// 3 letters, e.g. "B1712BEW") that Nominatim's free-text parser doesn't
// recognize as a postal code and can fail to match on — so this tries the
// address as given first, then again with that token stripped.
async function geocodeOnce(query: string): Promise<{ lat: number; lon: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ar&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ConectadoFlow-OrderTracking/1.0 (soporte@conectadoflow.app)' } });
  if (!res.ok) return null;
  const results = await res.json();
  const hit = results?.[0];
  return hit ? { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon) } : null;
}

async function geocode(address: string): Promise<{ lat: number; lon: number } | null> {
  if (!address?.trim()) return null;
  try {
    const direct = await geocodeOnce(address);
    if (direct) return direct;
    const withoutCpa = address.replace(/\b[A-Z]\d{4}[A-Z]{3}\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    if (withoutCpa && withoutCpa !== address) return await geocodeOnce(withoutCpa);
    return null;
  } catch {
    return null;
  }
}

async function handleSupplier(db: ReturnType<typeof admin>, token: string) {
  const { data: supplier, error: supplierErr } = await db
    .from('suppliers')
    .select('id, name, company, organization_id')
    .eq('share_token', token)
    .maybeSingle();
  if (supplierErr) return json({ error: 'No se pudo cargar la información' }, 500);
  if (!supplier) return json({ error: 'Este link ya no es válido. Pedile al contacto que te comparta uno nuevo.' }, 404);

  const [{ data: orders }, { data: config }] = await Promise.all([
    db.from('supplier_orders')
      .select('description, amount, paid_amount, currency, status, payment_status, order_date, expected_date, tracking_info')
      .eq('supplier_id', supplier.id)
      .order('order_date', { ascending: false }),
    db.from('app_config').select('company_name, logo_url, primary_color, billing_phone').eq('organization_id', supplier.organization_id).maybeSingle(),
  ]);

  const safeOrders = (orders || []).map((o) => ({
    description: o.description, amount: Number(o.amount) || 0, paid_amount: Number(o.paid_amount) || 0,
    currency: o.currency || 'ARS', status: o.status, payment_status: o.payment_status,
    order_date: o.order_date, expected_date: o.expected_date, tracking_info: o.tracking_info,
  }));
  const totals = safeOrders.reduce((acc, o) => ({
    ordered: acc.ordered + o.amount,
    paid: acc.paid + o.paid_amount,
    pending: acc.pending + Math.max(0, o.amount - o.paid_amount),
  }), { ordered: 0, paid: 0, pending: 0 });

  return json({
    supplier: { name: supplier.name, company: supplier.company },
    companyName: config?.company_name || 'Conectado Flow',
    logoUrl: config?.logo_url || null,
    primaryColor: config?.primary_color || '#465BE8',
    contactPhone: config?.billing_phone || null,
    orders: safeOrders,
    totals,
  });
}

async function handleOrder(db: ReturnType<typeof admin>, token: string) {
  const { data: sale, error: saleErr } = await db
    .from('sales')
    .select('id, number, client_name, items, gross_amount, discount, tax, total_amount, collected_amount, balance, currency, delivery_status, delivery_address, date, organization_id')
    .eq('share_token', token)
    .maybeSingle();
  if (saleErr) return json({ error: 'No se pudo cargar la información' }, 500);
  if (!sale) return json({ error: 'Este link ya no es válido. Pedile a quien te vendió que te comparta uno nuevo.' }, 404);

  const [{ data: config }, pin] = await Promise.all([
    db.from('app_config').select('company_name, logo_url, primary_color, billing_phone').eq('organization_id', sale.organization_id).maybeSingle(),
    geocode(sale.delivery_address),
  ]);

  return json({
    order: {
      number: sale.number, client_name: sale.client_name, date: sale.date,
      items: sale.items || [], currency: sale.currency || 'ARS',
      gross_amount: Number(sale.gross_amount) || 0, discount: Number(sale.discount) || 0, tax: Number(sale.tax) || 0,
      total_amount: Number(sale.total_amount) || 0, collected_amount: Number(sale.collected_amount) || 0, balance: Number(sale.balance) || 0,
      delivery_status: sale.delivery_status || 'Pedido recibido', delivery_address: sale.delivery_address || null,
    },
    companyName: config?.company_name || 'Conectado Flow',
    logoUrl: config?.logo_url || null,
    primaryColor: config?.primary_color || '#465BE8',
    contactPhone: config?.billing_phone || null,
    pin,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const body = await req.json().catch(() => ({}));
  const { token, kind } = body;
  if (!token || typeof token !== 'string') return json({ error: 'Falta el link' }, 400);

  const db = admin();
  return kind === 'order' ? handleOrder(db, token) : handleSupplier(db, token);
});
