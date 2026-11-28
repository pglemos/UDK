-- Taxa TEMPORÁRIA para o teste real de pagamento da inscrição 2027·1.
-- A InfinitePay não aceita link abaixo de R$ 1,00 (100 centavos).
-- Antes de abrir as inscrições, uma migração devolve a taxa para 40000 (R$ 400).
update public.seasons season
set registration_fee_cents = 100,
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null;
