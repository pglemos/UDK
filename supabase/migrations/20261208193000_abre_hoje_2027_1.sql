-- Inscrição 2027·1 aberta a partir de agora (08/12/2026), com a taxa cheia de R$ 450 até o desconto.
update public.seasons season
set registration_opens_at = now(),
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null;
