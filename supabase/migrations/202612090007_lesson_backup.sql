create table public.lesson_backup (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 80),
  step_id text not null check (char_length(step_id) between 1 and 80),
  primary key (user_id, lesson_id, step_id)
);

alter table public.lesson_backup enable row level security;
revoke all on public.lesson_backup from public, anon, authenticated;
grant select, insert on public.lesson_backup to authenticated;
create policy "read own lesson backup" on public.lesson_backup
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own lesson backup" on public.lesson_backup
  for insert to authenticated with check (user_id = (select auth.uid()));
