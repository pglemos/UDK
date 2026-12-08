-- Calendário da inscrição 2027·1, aplicado pelo relógio (sem migração na hora):
--   abre 10/12/2026 00:00; R$ 400 até 20/12/2026 23:59:59; a partir de 21/12/2026 00:00, R$ 450.
-- Horário de Brasília (America/Sao_Paulo, UTC-3, sem horário de verão).

alter table public.seasons
  add column if not exists registration_opens_at timestamptz,
  add column if not exists early_fee_cents integer
    check (early_fee_cents is null or early_fee_cents >= 100),
  add column if not exists early_fee_until timestamptz;

comment on column public.seasons.registration_opens_at is
  'Inscrição fechada antes deste instante, mesmo com status registration.';
comment on column public.seasons.early_fee_cents is
  'Taxa promocional, cobrada antes de early_fee_until; depois vale registration_fee_cents.';
comment on column public.seasons.early_fee_until is
  'Fim (exclusivo) da taxa promocional.';

update public.seasons season
set registration_opens_at = timestamptz '2026-12-10 00:00:00-03',
    early_fee_cents = 40000,
    early_fee_until = timestamptz '2026-12-21 00:00:00-03',
    registration_fee_cents = 45000,
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null;

-- Links de teste (R$ 1,00) ainda pendentes deixam de valer.
update public.payments payment
set status = 'cancelled',
    updated_at = now()
from public.registrations registration
join public.drivers driver on driver.id = registration.driver_id
join public.seasons season on season.id = driver.season_id
where payment.registration_id = registration.id
  and payment.status = 'pending'
  and payment.amount_cents < 40000
  and season.year = 2027
  and season.semester = 1;

-- Pagamento cancelado (preço vencido ou teste) nunca aprova inscrição.
create or replace function public.confirm_registration_payment(
  p_order_nsu text,
  p_transaction_nsu text,
  p_invoice_slug text,
  p_capture_method text,
  p_receipt_url text,
  p_paid_amount_cents integer,
  p_payload jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
begin
  select * into v_payment
  from public.payments
  where order_nsu = p_order_nsu
    and deleted_at is null
  for update;

  if not found then
    return 'unknown_order';
  end if;

  if v_payment.status = 'approved' then
    return 'already_approved';
  end if;

  if v_payment.status = 'cancelled' then
    return 'cancelled';
  end if;

  -- A mesma transação não pode aprovar outro pedido.
  if exists (
    select 1
    from public.payments
    where transaction_nsu = p_transaction_nsu
      and id <> v_payment.id
      and deleted_at is null
  ) then
    return 'duplicate_transaction';
  end if;

  update public.payments
  set status = 'approved',
      transaction_nsu = p_transaction_nsu,
      invoice_slug = p_invoice_slug,
      capture_method = p_capture_method,
      receipt_url = p_receipt_url,
      paid_amount_cents = p_paid_amount_cents,
      paid_at = now(),
      provider_payload = p_payload
  where id = v_payment.id;

  update public.registrations
  set status = 'analysis'
  where id = v_payment.registration_id
    and status in ('draft','submitted','documents_pending','payment_pending')
    and deleted_at is null;

  return 'approved';
end
$$;

revoke all on function public.confirm_registration_payment(text, text, text, text, text, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.confirm_registration_payment(text, text, text, text, text, integer, jsonb)
  to service_role;
