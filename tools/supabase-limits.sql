-- LastSet: limits and checks for the Supabase project. Paste into Supabase -> SQL Editor and run once.
-- Safe to run again. It changes no one's data.

-- 1. One person's backup may hold at most 5 MB. Three years of workouts are about 0.7 MB, so no real person gets near
--    it, but nobody can fill the free 500 MB database by saving a huge file into their own row. A save over the limit is
--    refused; the app keeps everything on the phone and says the backup will retry.
alter table public.user_data drop constraint if exists user_data_size;
alter table public.user_data add constraint user_data_size check (octet_length(data::text) <= 5 * 1024 * 1024);

-- 2. Check that the row rules are on. Expect: rls_on = true, then four rules (select, insert, update, delete),
--    each limited to auth.uid() = user_id.
select relrowsecurity as rls_on from pg_class where oid = 'public.user_data'::regclass;
select policyname, cmd, roles, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'user_data';

-- 3. Check that only signed-in people can use the table (anon must have nothing).
select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'user_data' and grantee in ('anon', 'authenticated') order by grantee;

-- 4. How big the backups are, to see how far the free plan goes (500 MB database).
select count(*) as people, pg_size_pretty(sum(pg_column_size(data))::bigint) as total,
       pg_size_pretty(max(pg_column_size(data))::bigint) as biggest from public.user_data;
