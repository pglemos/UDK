create extension if not exists pgtap;

begin;
select plan(12);

-- Três contas fictícias: curioso (só a conta), dono de um piloto e administrador.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'curioso.pii@example.invalid'),
  ('00000000-0000-0000-0000-0000000000c2', 'dono.pii@example.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'admin.pii@example.invalid');

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-0000000000c3', 'admin');

insert into public.drivers (id, profile_id, season_id, slug, full_name, sport_name, cpf, status, public_profile)
select '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c2', s.id,
       'dono-pii-teste', 'Dono Teste', 'Dono Teste', '52998224725', 'approved', true
from public.seasons s
where s.year = 2027 and s.semester = 1 and s.deleted_at is null;

create temp table _total as select count(*)::int as n from public.drivers;
grant select on _total to public;

select ok(not has_column_privilege('authenticated', 'public.drivers', 'cpf', 'select'), 'logado não tem SELECT em cpf');
select ok(not has_column_privilege('authenticated', 'public.drivers', 'whatsapp', 'select'), 'logado não tem SELECT em whatsapp');
select ok(not has_function_privilege('anon', 'public.drivers_full()', 'execute'), 'anônimo não executa drivers_full');

-- Curioso.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select throws_ok($$ select cpf from public.drivers limit 1 $$, '42501', null, 'curioso não lê cpf');
select throws_ok($$ select * from public.drivers limit 1 $$, '42501', null, 'curioso não lê a linha inteira');
select is((select sport_name from public.drivers where id = '00000000-0000-0000-0000-0000000000d1'), 'Dono Teste', 'curioso ainda vê o nome do piloto público');
select ok((select count(*) from public.public_portal_drivers) > 0, 'lista pública de pilotos continua para logado');
select is((select count(*)::int from public.drivers_full()), 0, 'curioso não recebe nenhuma ficha completa');

-- Dono.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select is((select count(*)::int from public.drivers_full()), 1, 'dono recebe só a própria ficha');
select is((select cpf from public.drivers_full()), '52998224725', 'dono lê o próprio cpf');

-- Administrador.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select is((select count(*)::int from public.drivers_full()), (select n from _total), 'admin recebe todas as fichas');
select lives_ok($$ update public.drivers set bio = 'ok' where id = '00000000-0000-0000-0000-0000000000d1' $$, 'admin continua editando piloto');

reset role;
select * from finish();
rollback;
