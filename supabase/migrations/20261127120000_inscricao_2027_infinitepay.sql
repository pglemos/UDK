-- Temporada 2027·1 (1º semestre), campos da inscrição paga via InfinitePay e
-- confirmação idempotente do pagamento.
--
-- Idempotente onde possível: pode ser reaplicada em teste de rollback sem
-- duplicar temporada, categorias ou termos.
--
-- Não contém dados pessoais. Termos e categorias são copiados da temporada 2026.

-- 1. Semestre e taxa de inscrição na temporada.
alter table public.seasons
  add column if not exists semester smallint not null default 2 check (semester in (1,2)),
  add column if not exists registration_fee_cents integer;

update public.seasons season
set semester = 2
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2026;

-- Uma temporada por ano passa a ser uma temporada por ano e semestre.
drop index if exists public.seasons_championship_id_year_ativo_idx;

create unique index if not exists seasons_championship_id_year_semester_ativo_idx
  on public.seasons (championship_id, year, semester)
  where deleted_at is null;

-- 2. Campos do responsável (piloto menor de idade) no cadastro de piloto.
alter table public.drivers
  add column if not exists guardian_full_name text,
  add column if not exists guardian_birth_date date,
  add column if not exists guardian_cpf text,
  add column if not exists guardian_email text,
  add column if not exists guardian_phone text;

-- Um perfil tem um piloto por temporada (antes, um piloto por perfil no total).
drop index if exists public.drivers_profile_id_ativo_idx;

create unique index if not exists drivers_profile_id_ativo_idx
  on public.drivers (profile_id, season_id)
  where deleted_at is null;

-- 3. Campos do pagamento na InfinitePay.
alter table public.payments
  add column if not exists provider text,
  add column if not exists order_nsu text unique,
  add column if not exists checkout_url text,
  add column if not exists invoice_slug text,
  add column if not exists transaction_nsu text,
  add column if not exists capture_method text check (capture_method in ('pix','credit_card')),
  add column if not exists receipt_url text,
  add column if not exists paid_amount_cents integer,
  add column if not exists paid_at timestamptz,
  add column if not exists provider_payload jsonb;

-- Uma inscrição de temporada ativa por piloto.
create unique index if not exists registrations_driver_season_ativo_idx
  on public.registrations (driver_id)
  where kind = 'season' and status <> 'cancelled' and deleted_at is null;

-- Um pagamento aberto (pendente ou aprovado) por inscrição: envios repetidos não criam dois pagamentos.
create unique index if not exists payments_registration_open_idx
  on public.payments (registration_id)
  where status in ('pending','approved') and deleted_at is null;

-- Uma transação da InfinitePay aprova no máximo um pagamento: impede reuso entre pedidos.
create unique index if not exists payments_transaction_nsu_idx
  on public.payments (transaction_nsu)
  where transaction_nsu is not null and deleted_at is null;

-- 4. Temporada UDK 2027·1, com categorias e termos copiados de 2026.
do $$
declare
  v_champ uuid;
  v_s26 uuid;
  v_s27 uuid;
  v_kind text;
  v_src public.terms%rowtype;
begin
  select id into v_champ
  from public.championships
  where slug = 'udk' and deleted_at is null
  limit 1;

  if v_champ is null then
    raise exception 'Campeonato udk não encontrado';
  end if;

  select id into v_s26
  from public.seasons
  where championship_id = v_champ and year = 2026 and deleted_at is null
  limit 1;

  if v_s26 is null then
    raise exception 'Temporada UDK 2026 não encontrada';
  end if;

  insert into public.seasons (championship_id, name, year, semester, status, registration_fee_cents)
  values (v_champ, 'UDK 2027 · 1º semestre', 2027, 1, 'draft', 40000)
  on conflict (championship_id, year, semester) where deleted_at is null do nothing;

  select id into v_s27
  from public.seasons
  where championship_id = v_champ and year = 2027 and semester = 1 and deleted_at is null;

  insert into public.categories (season_id, slug, name, color)
  select v_s27, category.slug, category.name, category.color
  from public.categories category
  where category.season_id = v_s26
    and category.slug in ('insanos','rapidos')
    and category.deleted_at is null
  on conflict (season_id, slug) where deleted_at is null do nothing;

  foreach v_kind in array array['regulation','image_authorization'] loop
    select * into v_src
    from public.terms
    where season_id = v_s26
      and kind = v_kind
      and status = 'published'
      and deleted_at is null
    order by version desc, created_at desc
    limit 1;

    if not found then
      raise notice 'Temporada 2026 sem termo publicado do tipo %: 2027·1 não recebe cópia. Publicar antes do lançamento.', v_kind;
      continue;
    end if;

    insert into public.terms (
      season_id, kind, title, version, content,
      required, status, effective_at
    )
    values (
      v_s27,
      v_kind,
      case v_kind
        when 'regulation' then 'Regulamento Oficial Campeonato Ultras do Kart — 1º semestre 2027'
        when 'image_authorization' then 'Autorização de uso de imagem — 1º semestre 2027'
        else v_src.title
      end,
      1,
      v_src.content,
      v_src.required,
      'published',
      now()
    )
    on conflict (season_id, kind, version) where deleted_at is null do nothing;
  end loop;
end
$$;

-- 5. Confirmação idempotente do pagamento, chamada pelo webhook com service_role.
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
