-- O piloto (ou responsável) podia alterar o valor da própria inscrição enquanto
-- ela não estava paga: a RLS libera a linha inteira. Só a organização muda o valor.
-- Sem auth.uid() (service role do servidor e SQL direto) nada muda.
create or replace function public.protect_registration_amount()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.amount_cents is distinct from old.amount_cents
     and auth.uid() is not null
     and not coalesce(
       public.can_manage_season((select d.season_id from public.drivers d where d.id = old.driver_id)),
       false)
  then
    raise exception 'Somente a organização pode alterar o valor da inscrição.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists registrations_protect_amount on public.registrations;
create trigger registrations_protect_amount
  before update on public.registrations
  for each row execute function public.protect_registration_amount();
