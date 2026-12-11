// Conectado Flow — public "estado de situación" for one supplier.
//
// Called with no login at all (the supplier opens a link, not the app) —
// so this must NOT go through PostgREST with the anon key (that would
// need an RLS policy readable by anyone holding any valid-looking id,
// which risks enumeration). Instead it uses the service role key to look
// up the supplier by its own random share_token, and returns only that
// supplier's own orders — never anything else in the organization.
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const body = await req.json().catch(() => ({}));
  const { token } = body;
  if (!token || typeof token !== 'string') return json({ error: 'Falta el link' }, 400);

  const db = admin();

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
    db.from('app_config').select('company_name').eq('organization_id', supplier.organization_id).maybeSingle(),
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
    orders: safeOrders,
    totals,
  });
});
