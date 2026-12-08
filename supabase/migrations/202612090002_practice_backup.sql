create table if not exists public.practice_backup (
  user_id uuid not null references auth.users(id) on delete cascade,
  practice_account text not null check (char_length(practice_account) between 1 and 161),
  problem_id text not null check (char_length(problem_id) between 1 and 256),
  done_at timestamptz not null,
  day date,
  how text not null check (how in ('self', 'gfg', 'gfg-import', 'leetcode')),
  primary key (user_id, practice_account, problem_id)
);

alter table public.practice_backup enable row level security;
revoke all on public.practice_backup from anon, authenticated;
grant select, insert on public.practice_backup to authenticated;

create policy "read own practice backup" on public.practice_backup
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own practice backup" on public.practice_backup
  for insert to authenticated with check (user_id = (select auth.uid()));
