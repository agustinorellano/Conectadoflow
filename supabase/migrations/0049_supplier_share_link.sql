-- Link público de "estado de situación" por proveedor: un token propio,
-- no el id del proveedor, para que invalidar/rotar el link no dependa de
-- borrar o recrear el registro. La lectura pública pasa por la Edge
-- Function supplier-status (service role, nunca por PostgREST/anon), así
-- que no hace falta ninguna policy de RLS nueva acá.
alter table public.suppliers add column if not exists share_token text unique;
create index if not exists suppliers_share_token_idx on public.suppliers(share_token) where share_token is not null;

notify pgrst, 'reload schema';
