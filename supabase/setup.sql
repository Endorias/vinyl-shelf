-- Vinyl Shelf database. Run this once in Supabase: SQL Editor > New query > Run.
-- One row per person, which only that person can read or change.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint profiles_data_is_small check (pg_column_size(data) < 1000000)
);

alter table public.profiles enable row level security;

-- Visitors who aren't signed in get nothing at all.
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

create policy "Read your own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Create your own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Change your own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
