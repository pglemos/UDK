create extension if not exists pgtap;

begin;
select plan(24);

-- Temporada 2027·1 e cópias de 2026.
select is(
  (select registration_fee_cents from public.seasons where year = 2027 and semester = 1 and deleted_at is null),
  45000,
  'season 2027 semester 1 full fee is 45000 cents'
);

select is(
  (select early_fee_cents || '@' || to_char(early_fee_until at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI')
   from public.seasons where year = 2027 and semester = 1 and deleted_at is null),
  '40000@2026-12-21 00:00',
  'early fee 40000 until 21/12 00:00 Brasilia (exclusive)'
);

select is(
  (select to_char(registration_opens_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI')
   from public.seasons where year = 2027 and semester = 1 and deleted_at is null),
  '2026-12-10 00:00',
  'registration opens 10/12 00:00 Brasilia'
);

select is(
  (select count(*)::int from public.payments p
   join public.registrations r on r.id = p.registration_id
   join public.drivers d on d.id = r.driver_id
   join public.seasons s on s.id = d.season_id
   where s.year = 2027 and p.status = 'pending' and p.amount_cents < 40000),
  0,
  'no pending test link below 40000 survives'
);

select is(
  (select semester::int from public.seasons s join public.championships c on c.id = s.championship_id where c.slug = 'udk' and s.year = 2026),
  2,
  'udk 2026 is semester 2'
);

select is(
  (select status from public.seasons where year = 2027 and semester = 1 and deleted_at is null),
  'registration',
  'season 2027 semester 1 is in registration (opening gated by registration_opens_at)'
);

select results_eq(
  $$ select slug from public.categories c join public.seasons s on s.id = c.season_id where s.year = 2027 and s.semester = 1 and c.deleted_at is null order by slug $$,
  $$ select unnest(array['insanos','rapidos']) $$,
  '2027 categories are insanos and rapidos'
);

select results_eq(
  $$ select c.color from public.categories c join public.seasons s on s.id = c.season_id where s.year = 2027 and s.semester = 1 and c.deleted_at is null order by c.slug $$,
  $$ select c.color from public.categories c join public.seasons s on s.id = c.season_id where s.year = 2026 and c.slug in ('insanos','rapidos') and c.deleted_at is null order by c.slug $$,
  '2027 categories keep the 2026 colors'
);

select ok(
  exists (
    select 1
    from public.terms t
    join public.seasons s on s.id = t.season_id
    where s.year = 2027 and s.semester = 1
      and t.kind = 'regulation'
      and t.status = 'published'
      and t.version = 1
      and t.title = 'Regulamento Oficial Campeonato Ultras do Kart — 1º semestre 2027'
      and t.deleted_at is null
  ),
  'regulation copied to season 2027 semester 1 as published with 2027 title'
);

-- Piloto com cadastro em 2026 também se inscreve em 2027.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000a1', 'piloto.teste.2027@example.invalid');

insert into public.drivers (profile_id, season_id, slug, full_name, sport_name, status, public_profile)
select
  '00000000-0000-0000-0000-0000000000a1',
  s.id,
  'piloto-teste-2026',
  'Piloto Teste',
  'Piloto Teste',
  'approved',
  true
from public.seasons s
where s.year = 2026
limit 1;

select lives_ok(
  $$ insert into public.drivers (id, profile_id, season_id, slug, full_name, sport_name, status, public_profile)
     select '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', s.id, 'piloto-teste-2027', 'Piloto Teste', 'Piloto Teste', 'pending', false
     from public.seasons s where s.year = 2027 and s.semester = 1 $$,
  'returning driver can be enrolled in 2027'
);

set local role anon;
select is_empty(
  $$ select 1 from public.drivers where id = '00000000-0000-0000-0000-0000000000b2' $$,
  'anon does not see the pending 2027 driver row'
);
reset role;

select throws_ok(
  $$ insert into public.drivers (profile_id, season_id, slug, full_name, sport_name, status, public_profile)
     select '00000000-0000-0000-0000-0000000000a1', s.id, 'piloto-teste-duplicado', 'Piloto Teste', 'Piloto Teste', 'pending', false
     from public.seasons s where s.year = 2027 and s.semester = 1 $$,
  '23505',
  null,
  'second 2027 driver row for the same profile fails'
);

-- Inscrição e confirmação de pagamento.
insert into public.registrations (driver_id, kind, status, amount_cents)
select d.id, 'season', 'payment_pending', 40000
from public.drivers d
join public.seasons s on s.id = d.season_id
where d.profile_id = '00000000-0000-0000-0000-0000000000a1'
  and s.year = 2027 and s.semester = 1;

insert into public.payments (registration_id, amount_cents, method, status, order_nsu)
select r.id, 40000, 'pix', 'pending', 'test-order-2027-1'
from public.registrations r
where r.kind = 'season' and r.status = 'payment_pending'
  and r.driver_id in (
    select d.id from public.drivers d
    join public.seasons s on s.id = d.season_id
    where d.profile_id = '00000000-0000-0000-0000-0000000000a1' and s.year = 2027
  );

select throws_ok(
  $$ insert into public.payments (registration_id, amount_cents, method, status, order_nsu)
     select r.id, 40000, 'pix', 'pending', 'test-order-2027-dup'
     from public.registrations r
     where r.kind = 'season' and r.status = 'payment_pending'
       and r.driver_id in (
         select d.id from public.drivers d
         join public.seasons s on s.id = d.season_id
         where d.profile_id = '00000000-0000-0000-0000-0000000000a1' and s.year = 2027
       ) $$,
  '23505',
  null,
  'second open payment for same registration fails'
);

select is(
  public.confirm_registration_payment('test-order-2027-1', 'tx-1', 'slug-1', 'pix', 'https://example.invalid/r/1', 40000, '{"ok":true}'::jsonb),
  'approved',
  'first confirmation approves the payment'
);

select is(
  (select r.status from public.registrations r join public.payments p on p.registration_id = r.id where p.order_nsu = 'test-order-2027-1'),
  'analysis',
  'registration moves to analysis after confirmation'
);

select is(
  (select status from public.payments where order_nsu = 'test-order-2027-1'),
  'approved',
  'payment row is approved'
);

select is(
  public.confirm_registration_payment('test-order-2027-1', 'tx-2', 'slug-2', 'credit_card', 'https://example.invalid/r/2', 1, '{"ok":false}'::jsonb),
  'already_approved',
  'second confirmation is idempotent'
);

select is(
  (select transaction_nsu || ':' || paid_amount_cents::text from public.payments where order_nsu = 'test-order-2027-1'),
  'tx-1:40000',
  'second confirmation does not overwrite the first payment data'
);

select is(
  public.confirm_registration_payment('no-such-order', 'tx-x', 'slug-x', 'pix', null, 40000, '{}'::jsonb),
  'unknown_order',
  'unknown order returns unknown_order'
);

-- Segundo pedido de outro piloto tentando reusar a transação já aprovada.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000a2', 'piloto.teste.2027.b@example.invalid');

insert into public.drivers (id, profile_id, season_id, slug, full_name, sport_name, status, public_profile)
select '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a2', s.id, 'piloto-teste-2027-b', 'Piloto Teste B', 'Piloto Teste B', 'pending', false
from public.seasons s
where s.year = 2027 and s.semester = 1 and s.deleted_at is null;

insert into public.registrations (driver_id, kind, status, amount_cents)
values ('00000000-0000-0000-0000-0000000000b3', 'season', 'payment_pending', 40000);

insert into public.payments (registration_id, amount_cents, method, status, order_nsu)
select r.id, 40000, 'pix', 'pending', 'test-order-2027-2'
from public.registrations r
where r.driver_id = '00000000-0000-0000-0000-0000000000b3';

select is(
  public.confirm_registration_payment('test-order-2027-2', 'tx-1', 'slug-1', 'pix', null, 40000, '{}'::jsonb),
  'duplicate_transaction',
  'transaction reused by another order is rejected'
);

select is(
  (select status from public.payments where order_nsu = 'test-order-2027-2'),
  'pending',
  'payment of the order that reused the transaction stays pending'
);

set local role authenticated;
select throws_ok(
  $$ select public.confirm_registration_payment('test-order-2027-1', 'tx-3', 'slug-3', 'pix', null, 40000, '{}'::jsonb) $$,
  '42501',
  null,
  'authenticated cannot execute confirm_registration_payment'
);
reset role;

select throws_ok(
  $$ insert into public.registrations (driver_id, kind, status, amount_cents)
     select d.id, 'season', 'draft', 40000
     from public.drivers d
     join public.seasons s on s.id = d.season_id
     where d.profile_id = '00000000-0000-0000-0000-0000000000a1' and s.year = 2027 $$,
  '23505',
  null,
  'one active season registration per driver'
);

-- Pagamento cancelado nunca aprova.
update public.payments set status = 'cancelled' where order_nsu = 'test-order-2027-2';
select is(
  public.confirm_registration_payment('test-order-2027-2', 'tx-cancel', 'slug-c', 'pix', null, 40000, '{}'::jsonb),
  'cancelled',
  'cancelled payment is never approved'
);

select * from finish();
rollback;
