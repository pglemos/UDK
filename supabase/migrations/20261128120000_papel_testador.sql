-- Papel `tester`: deixa uma conta fazer a inscrição antes da temporada abrir (teste real de pagamento).
-- Não dá acesso ao painel: nenhuma policy nem tela de equipe reconhece esse papel.
-- Conceder com expires_at, direto no banco (sem dados pessoais em migração).
alter table public.user_roles drop constraint user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('admin','organization','judge','marshal','finance','editor','sponsor','driver','guardian','tester'));
