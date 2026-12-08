create table public.batch_join_codes (
  batch_code text primary key check (char_length(batch_code) between 1 and 30),
  code_digest bytea not null unique,
  expires_at timestamptz not null
);
alter table public.batch_join_codes enable row level security;
revoke all on public.batch_join_codes from public, anon, authenticated;

create function public.join_batch_with_code(invite_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  normalized text := lower(btrim(invite_code));
  invited_batch text;
  current_batch text;
begin
  if viewer is null or normalized is null or char_length(normalized) <> 32
    or normalized !~ '^[0-9a-f]{32}$' then
    return null;
  end if;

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
