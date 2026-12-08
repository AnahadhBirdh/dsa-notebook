create table public.batch_join_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts between 1 and 5)
);
alter table public.batch_join_attempts enable row level security;
revoke all on public.batch_join_attempts from public, anon, authenticated;

create or replace function public.join_batch_with_code(invite_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  normalized text := lower(btrim(invite_code));
  invited_batch text;
  current_batch text;
begin
  if viewer is null or normalized is null or normalized !~ '^[a-z0-9]{8,32}$' then
    return null;
  end if;

  insert into public.batch_join_attempts as a (user_id, window_started_at, attempts)
  values (viewer, now(), 1)
  on conflict (user_id) do update
    set window_started_at = case when a.window_started_at <= now() - interval '15 minutes'
      then now() else a.window_started_at end,
    attempts = case when a.window_started_at <= now() - interval '15 minutes'
      then 1 else a.attempts + 1 end
    where a.window_started_at <= now() - interval '15 minutes' or a.attempts < 5;
  if not found then return null; end if;

  select c.batch_code into invited_batch
  from public.batch_join_codes c
  where c.code_digest = sha256(convert_to(normalized, 'UTF8')) and c.expires_at > now()
  for share;

  if invited_batch is null then return null; end if;

  insert into public.batch_members (user_id, batch_code)
  values (viewer, invited_batch)
  on conflict (user_id) do nothing;

  select b.batch_code into current_batch from public.batch_members b where b.user_id = viewer;
  if current_batch = invited_batch then return current_batch; end if;
  return null;
end;
$$;

revoke all on function public.join_batch_with_code(text) from public, anon, authenticated;
grant execute on function public.join_batch_with_code(text) to authenticated;
