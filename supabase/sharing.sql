-- View-only links to a shelf.
-- Run once in Supabase (SQL Editor > New query > Run), after setup.sql.

-- The secret part of a share link. Empty means the shelf isn't shared.
alter table public.profiles add column share_id uuid unique;

-- Whoever has a link can read that one shelf's albums and nothing else:
-- not the owner's email, id or volume. The table itself stays closed to them.
create function public.shared_shelf(link uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('added', data -> 'added', 'removed', data -> 'removed')
  from public.profiles
  where share_id = link
$$;

revoke all on function public.shared_shelf(uuid) from public;
grant execute on function public.shared_shelf(uuid) to anon, authenticated;
