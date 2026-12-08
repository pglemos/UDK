-- Inscrições 2027·1 vão até lotar o grid: 60 inscrições pagas.
-- Com o limite atingido o site não gera link novo. Quem já tinha link aberto e paga
-- depois é aprovado (o dinheiro entrou), então o total pode passar um pouco de 60.

alter table public.seasons
  add column if not exists registration_limit integer
    check (registration_limit is null or registration_limit > 0);

comment on column public.seasons.registration_limit is
  'Máximo de inscrições pagas; sem valor, sem limite.';

update public.seasons season
set registration_limit = 60,
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null;

-- Inscrições com pagamento aprovado na temporada.
create or replace function public.season_paid_registrations(p_season_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct registration.id)::integer
  from public.payments payment
  join public.registrations registration on registration.id = payment.registration_id
  join public.drivers driver on driver.id = registration.driver_id
  where payment.status = 'approved'
    and payment.deleted_at is null
    and registration.deleted_at is null
    and registration.status <> 'cancelled'
    and driver.season_id = p_season_id;
$$;

revoke all on function public.season_paid_registrations(uuid) from public, anon, authenticated;
grant execute on function public.season_paid_registrations(uuid) to service_role;
