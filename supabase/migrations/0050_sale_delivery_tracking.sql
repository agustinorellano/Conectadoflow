-- Seguimiento de entrega por venta + link público de solo lectura para que
-- el cliente lo siga (mismo patrón que share_token en suppliers: un token
-- propio, no el id de la venta, leído por una Edge Function con service
-- role — nunca por PostgREST/anon, así que no hace falta RLS pública).
alter table public.sales add column if not exists share_token text unique;
alter table public.sales add column if not exists delivery_address text;
alter table public.sales add column if not exists delivery_status text
  check (delivery_status in ('Pedido recibido', 'Preparando', 'En camino', 'Entregado'))
  default 'Pedido recibido';

create index if not exists sales_share_token_idx on public.sales(share_token) where share_token is not null;

notify pgrst, 'reload schema';
