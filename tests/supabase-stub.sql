-- The parts of Supabase the migration relies on, so it runs on a plain Postgres in the tests:
-- the auth.users table, auth.uid() read from the request's JWT, and the "authenticated" role
-- with the table rights Supabase grants it by default.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role authenticated;
grant usage on schema public, auth to authenticated;
grant execute on function auth.uid() to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
