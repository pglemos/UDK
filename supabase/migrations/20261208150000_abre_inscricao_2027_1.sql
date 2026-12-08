-- Temporada 2027·1 em "Inscrições abertas". O site só aceita inscrição a partir de
-- registration_opens_at (10/12/2026 00:00, Brasília); antes disso mostra quando abre.
update public.seasons season
set status = 'registration',
    updated_at = now()
from public.championships championship
where championship.id = season.championship_id
  and championship.slug = 'udk'
  and season.year = 2027
  and season.semester = 1
  and season.deleted_at is null
  and season.status = 'draft';
