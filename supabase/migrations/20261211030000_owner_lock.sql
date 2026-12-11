-- Private mode: Peitho serves exactly one account. Everyone else is refused by the database
-- itself (restrictive row level security) and by every edge function.

-- The one account allowed in, plus a server-only pepper. The sign-in password stored in
-- Supabase Auth is HMAC(pepper, what the owner types), so it can only be produced by the
-- `login` function, which is where the cool-off lives. Guessing against Auth directly is useless.
create table public.app_owner (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pepper text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.app_owner enable row level security;
revoke all on public.app_owner from anon, authenticated;

-- The owner is whoever owns the workspace that is connected to the real Meta account.
insert into public.app_owner (user_id)
select w.owner from public.workspaces w join public.meta_connections m on m.workspace_id = w.id
order by m.created_at limit 1;

-- Failed sign-ins per address ('*' = everyone together), for the cool-off.
create table public.login_attempts (
  ip text primary key,
  fails int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_owner where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated, service_role;

-- Restrictive policies are ANDed with the existing "own workspace" ones.
create policy "owner only" on public.workspaces as restrictive for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy "owner only" on public.ads as restrictive for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy "owner only" on public.comments as restrictive for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
