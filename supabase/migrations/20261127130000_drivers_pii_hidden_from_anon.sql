-- Dados pessoais dos pilotos não podem ser lidos sem login.
-- A política public_drivers deixa o role anon ler linhas de pilotos públicos e aprovados,
-- então o grant de tabela foi trocado por grant por coluna, sem as colunas pessoais.
-- As páginas públicas leem apenas as views public_portal_* (security_invoker), que usam
-- colunas não pessoais. O role authenticated não é alterado aqui.

revoke select on public.drivers from anon;

do $$
declare
  v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into v_cols
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'drivers'
    and column_name not in (
      'cpf',
      'whatsapp',
      'email',
      'birth_date',
      'age',
      'weight_kg',
      'height_cm',
      'gender',
      'state',
      'emergency_contact_name',
      'emergency_contact_phone',
      'medical_restrictions',
      'allergies',
      'medications',
      'operational_notes',
      'contact_authorized',
      'regulation_acknowledged',
      'participation_acknowledged',
      'image_authorized',
      'guardian_full_name',
      'guardian_birth_date',
      'guardian_cpf',
      'guardian_email',
      'guardian_phone'
    );

  execute format('grant select (%s) on public.drivers to anon', v_cols);
end
$$;
