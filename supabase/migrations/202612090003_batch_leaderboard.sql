-- Batch membership is assigned by a project administrator.
create table public.batch_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  batch_code text not null check (char_length(batch_code) between 1 and 30)
);
create index batch_members_batch_code_idx on public.batch_members(batch_code);
alter table public.batch_members enable row level security;
revoke all on public.batch_members from public, anon, authenticated;

-- A separate, revocable opt-in picks one practice account to rank.
create table public.leaderboard_shares (
  user_id uuid primary key references public.batch_members(user_id) on delete cascade,
  practice_account text not null check (char_length(practice_account) between 1 and 161),
  foreign key (user_id) references public.profiles(id) on delete cascade
);
alter table public.leaderboard_shares enable row level security;
revoke all on public.leaderboard_shares from public, anon, authenticated;

create function public.set_leaderboard_share(account_scope text)
returns void language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Sign in required'; end if;
  if account_scope is null then
    delete from public.leaderboard_shares where user_id = viewer;
    return;
  end if;
  if not exists (select 1 from public.batch_members b where b.user_id = viewer) then
    raise exception 'Batch membership required';
  end if;
  if not exists (select 1 from public.profiles p where p.id = viewer and p.is_public) then
    raise exception 'Classmate visibility must be enabled';
  end if;
  if not exists (select 1 from public.practice_backup p where p.user_id = viewer and p.practice_account = account_scope) then
    raise exception 'Back up this practice account first';
  end if;
  insert into public.leaderboard_shares (user_id, practice_account)
  values (viewer, account_scope)
  on conflict (user_id) do update set practice_account = excluded.practice_account;
end;
$$;

create function public.my_batch_leaderboard()
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (
    select b.batch_code
    from public.batch_members b where b.user_id = auth.uid()
  ), entries as (
    select p.id as sort_id, p.display_name as name, (p.id = auth.uid()) as is_you,
      count(distinct solve.problem_id) as solved
    from viewer v
    join public.batch_members b on b.batch_code = v.batch_code
    join public.profiles p on p.id = b.user_id and p.is_public
    join public.leaderboard_shares s on s.user_id = b.user_id
    join public.practice_backup solve on solve.user_id = s.user_id and solve.practice_account = s.practice_account
    group by p.id, p.display_name
  ), ranked as (
    select *, rank() over(order by solved desc) as position from entries
  )
  select jsonb_build_object(
    'batch', (select batch_code from viewer),
    'sharing', exists(select 1 from ranked where is_you),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'solved', solved, 'is_you', is_you, 'position', position)
        order by position, name, sort_id) from ranked
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.set_leaderboard_share(text) from public, anon, authenticated;
revoke all on function public.my_batch_leaderboard() from public, anon, authenticated;
grant execute on function public.set_leaderboard_share(text) to authenticated;
grant execute on function public.my_batch_leaderboard() to authenticated;
