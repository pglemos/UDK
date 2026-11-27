create extension if not exists pgtap;

begin;
select plan(20);

-- Dados pessoais dos pilotos ficam fora do alcance do role anon.
select is(has_column_privilege('anon', 'public.drivers', 'cpf', 'select'), false, 'anon cannot read cpf');
select is(has_column_privilege('anon', 'public.drivers', 'whatsapp', 'select'), false, 'anon cannot read whatsapp');
select is(has_column_privilege('anon', 'public.drivers', 'email', 'select'), false, 'anon cannot read email');
select is(has_column_privilege('anon', 'public.drivers', 'birth_date', 'select'), false, 'anon cannot read birth_date');
select is(has_column_privilege('anon', 'public.drivers', 'guardian_cpf', 'select'), false, 'anon cannot read guardian_cpf');

-- Colunas públicas continuam legíveis.
select is(has_column_privilege('anon', 'public.drivers', 'slug', 'select'), true, 'anon can read slug');
select is(has_column_privilege('anon', 'public.drivers', 'full_name', 'select'), true, 'anon can read full_name');
select is(has_column_privilege('anon', 'public.drivers', 'public_profile', 'select'), true, 'anon can read public_profile');
select is(has_column_privilege('anon', 'public.drivers', 'status', 'select'), true, 'anon can read status');

set local role anon;

select lives_ok('select count(*) from public.public_portal_calendar', 'anon can still query public_portal_calendar');
select lives_ok('select count(*) from public.public_portal_categories', 'anon can still query public_portal_categories');
select lives_ok('select count(*) from public.public_portal_drivers', 'anon can still query public_portal_drivers');
select lives_ok('select count(*) from public.public_portal_laps', 'anon can still query public_portal_laps');
select lives_ok('select count(*) from public.public_portal_news', 'anon can still query public_portal_news');
select lives_ok('select count(*) from public.public_portal_regulations', 'anon can still query public_portal_regulations');
select lives_ok('select count(*) from public.public_portal_result_entries', 'anon can still query public_portal_result_entries');
select lives_ok('select count(*) from public.public_portal_results', 'anon can still query public_portal_results');
select lives_ok('select count(*) from public.public_portal_sponsors', 'anon can still query public_portal_sponsors');
select lives_ok('select count(*) from public.public_portal_standings', 'anon can still query public_portal_standings');

select throws_ok(
  'select cpf from public.drivers limit 1',
  '42501',
  null,
  'anon select cpf from drivers fails'
);

reset role;

select * from finish();
rollback;
