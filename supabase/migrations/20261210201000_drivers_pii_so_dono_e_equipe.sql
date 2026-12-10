-- Antes: qualquer conta logada lia CPF, WhatsApp, e-mail, nascimento e saúde de pilotos
-- com perfil público (policy own_driver + SELECT em todas as colunas).
-- Agora o usuário logado lê direto da tabela só as mesmas colunas públicas do anônimo;
-- a ficha completa sai de public.drivers_full(), que filtra por dono e equipe.
revoke select on public.drivers from authenticated;

grant select (
  id, profile_id, season_id, category_id, slug, full_name, sport_name, number,
  avatar_url, hero_image_url, team_name, city, bio, previous_position,
  public_profile, status, created_at, updated_at, deleted_at
) on public.drivers to authenticated;
