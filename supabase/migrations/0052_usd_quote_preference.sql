-- El selector de Ingresos mostraba "USD" y "USD blue" como dos pills
-- separadas (misma bandera, dos cotizaciones) — el usuario pidió en su
-- lugar una sola "USD" cuya cotización (oficial o blue) se elige una vez
-- en Configuración, no en cada vista.
alter table public.app_config add column if not exists usd_quote text not null default 'oficial' check (usd_quote in ('oficial', 'blue'));

notify pgrst, 'reload schema';
