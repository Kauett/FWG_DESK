-- =============================================================================
-- FWG Service Desk - Supabase Security Hardening (RLS)
-- =============================================================================
-- Execute este script no SQL Editor do Supabase APOS rodar `python manage.py migrate`.
--
-- Por que isso e importante?
-- O Django cria todas as tabelas no schema `public`, que e exposto por padrao
-- na Data API (PostgREST) do Supabase. Ativar RLS sem policies permissivas
-- bloqueia totalmente o acesso via chave `anon` / `authenticated` pela API
-- publica do Supabase, enquanto o backend Django continua operando normalmente
-- atraves da conexao direta/pooler com a role `postgres` (que possui BYPASSRLS).
-- =============================================================================

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', r.tablename);
    END LOOP;
END $$;
