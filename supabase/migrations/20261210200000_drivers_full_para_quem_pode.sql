-- Ficha completa do piloto (com dados pessoais) só para quem tem direito:
-- o próprio piloto, o responsável, administração, organização e financeiro da temporada.
-- O painel passa a ler os dados pessoais por aqui.
create or replace function public.drivers_full()
returns setof public.drivers
language sql
stable
security definer
set search_path = public
as $$
  select driver.*
  from public.drivers driver
  where driver.profile_id = auth.uid()
     or public.is_admin()
     or public.can_manage_season(driver.season_id)
     or public.can_finance_season(driver.season_id)
     or public.is_guardian_of_driver(driver.id);
$$;

revoke all on function public.drivers_full() from public, anon;
grant execute on function public.drivers_full() to authenticated, service_role;
