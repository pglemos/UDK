-- A política restritiva se aplica junto a todas as políticas permissivas de INSERT.
create policy registrations_insert_staff_only
on public.registrations
as restrictive
for insert to authenticated
with check (
  public.is_admin()
  or exists (
    select 1
    from public.drivers d
    where d.id = registrations.driver_id
      and public.can_manage_season(d.season_id)
      and (
        registrations.stage_id is null
        or exists (
          select 1
          from public.stages s
          where s.id = registrations.stage_id
            and s.season_id = d.season_id
        )
      )
  )
);
