-- "This looks wrong" in the Playground: a signed-in student can send the code whose picture,
-- complexity or output looks wrong, so it can be checked and added to the test programs
-- (tests/playground-corpus.json). Students can only add reports, never read them (not even their
-- own); the site's owner reads them in the Supabase dashboard (Table Editor → playground_reports).
-- At most 20 reports per student per day.

create table if not exists public.playground_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('picture', 'complexity', 'output', 'other')),
  note text not null default '' check (char_length(note) <= 500),
  lang text not null check (lang in ('c', 'cpp')),
  entry text check (entry is null or char_length(entry) between 1 and 64),
  code text not null check (char_length(code) between 1 and 20000),
  args jsonb not null default '{}'::jsonb check (jsonb_typeof(args) = 'object' and pg_column_size(args) <= 2000),
  stdin text not null default '' check (char_length(stdin) <= 2000)
);

create index if not exists playground_reports_user_day on public.playground_reports (user_id, created_at);

alter table public.playground_reports enable row level security;
revoke all on public.playground_reports from anon, authenticated;
grant insert (kind, note, lang, entry, code, args, stdin) on public.playground_reports to authenticated;

drop policy if exists "add own playground report" on public.playground_reports;
create policy "add own playground report" on public.playground_reports
  for insert to authenticated with check (user_id = (select auth.uid()));

-- 20 a day per student (counted by the database, so it can't be skipped from the browser)
create or replace function public.playground_reports_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.playground_reports r
      where r.user_id = new.user_id and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports today (20 a day)' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.playground_reports_limit() from public, anon, authenticated;

drop trigger if exists playground_reports_limit on public.playground_reports;
create trigger playground_reports_limit
  before insert on public.playground_reports
  for each row execute function public.playground_reports_limit();
