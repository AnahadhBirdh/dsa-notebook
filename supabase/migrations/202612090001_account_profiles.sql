-- First account slice. Run before enabling the account frontend.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  batch text,
  gfg_username text check (gfg_username ~ '^[A-Za-z0-9_.-]{1,40}$'),
  leetcode_username text check (leetcode_username ~ '^[A-Za-z0-9_.-]{1,40}$'),
  is_public boolean not null default false,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles alter column is_public set default false;
alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, display_name, batch, gfg_username, leetcode_username, is_public) on public.profiles to authenticated;
grant update (id, display_name, batch, gfg_username, leetcode_username, is_public) on public.profiles to authenticated;

-- The handoff's starter policy allowed reads of other public profiles.
-- Keep reads owner-only until the batch membership model is in place.
drop policy if exists "read visible profiles" on public.profiles;
drop policy if exists "read own profile" on public.profiles;
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "insert own profile" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.set_profile_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists set_profile_updated_at on public.profiles;
create trigger set_profile_updated_at before update on public.profiles
  for each row execute function public.set_profile_updated_at();
