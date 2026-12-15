-- Defence in depth. The app talks to Postgres through a trusted server-side role
-- (table owner), which bypasses RLS. Enabling RLS with NO policies means that if the
-- database is ever exposed through Supabase's public REST/GraphQL API (anon /
-- authenticated roles) nothing can be read or written directly. All access goes through
-- the server functions, which enforce role-based permission checks.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
