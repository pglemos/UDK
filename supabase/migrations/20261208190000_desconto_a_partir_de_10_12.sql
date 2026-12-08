-- Início do desconto da inscrição 2027·1 (a abertura antecipada vem na migração seguinte,
-- depois do site já saber de early_fee_from; senão o site antigo cobraria R$ 400 hoje).
-- O desconto (R$ 400) vale de 10/12/2026 00:00 até 20/12/2026 23:59:59; depois volta a R$ 450.
-- Horário de Brasília. Tudo pelo relógio, sem migração na hora da virada.

alter table public.seasons
  add column if not exists early_fee_from timestamptz;

comment on column public.seasons.early_fee_from is
  'Início da taxa promocional; sem valor, vale desde a abertura.';

update public.seasons season
set early_fee_from = timestamptz '2026-12-10 00:00:00-03',
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null;
