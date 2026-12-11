-- Rediseño de Costos: cada gasto necesita un estado de pago (Pagado /
-- Pendiente), igual que ya existe en supplier_orders.payment_status.
-- Default 'Pagado' porque hasta ahora todo gasto cargado se asumía ya
-- pagado (no había campo) — no cambia el significado de los gastos
-- existentes, solo lo hace explícito.
alter table public.expenses add column if not exists status text not null default 'Pagado' check (status in ('Pagado', 'Pendiente'));

notify pgrst, 'reload schema';
