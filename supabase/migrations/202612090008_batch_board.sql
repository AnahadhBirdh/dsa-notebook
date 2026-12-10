-- The full leaderboard for the design (heap, points, easy/medium/hard, streaks, lessons, memory map).
-- Read-only and additive: no table changes. It returns, for every classmate in YOUR batch who has
-- turned on public AND shares a score, the same rows my_batch_leaderboard() already counts:
-- which sheet problems they solved (id + day) and how many steps they viewed in each lesson.
-- The browser turns that into points (easy×1 + medium×3 + hard×6), streaks and ranks.
-- Usernames, email and My Notes are never returned.
create or replace function public.my_batch_board()
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (
    select b.batch_code from public.batch_members b where b.user_id = auth.uid()
  ), eligible as (
    select p.id, p.display_name, s.practice_account
    from viewer v
    join public.batch_members b on b.batch_code = v.batch_code
    join public.profiles p on p.id = b.user_id and p.is_public
    join public.leaderboard_shares s on s.user_id = b.user_id
  ), people as (
    select e.id, e.display_name,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', x.problem_id, 'day', x.day) order by x.problem_id)
        from public.practice_backup x
        where x.user_id = e.id and x.practice_account = e.practice_account
      ), '[]'::jsonb) as problems,
      coalesce((
        select jsonb_object_agg(l.lesson_id, l.steps)
        from (
          select lb.lesson_id, count(*) as steps
          from public.lesson_backup lb where lb.user_id = e.id group by lb.lesson_id
        ) l
      ), '{}'::jsonb) as lessons
    from eligible e
  )
  select jsonb_build_object(
    'batch', (select batch_code from viewer),
    'members', (select count(*) from public.batch_members b join viewer v on b.batch_code = v.batch_code),
    'sharing', exists(select 1 from eligible where id = auth.uid()),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', id, 'name', display_name, 'is_you', id = auth.uid(),
        'problems', problems, 'lessons', lessons
      ) order by display_name, id)
      from people
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.my_batch_board() from public, anon, authenticated;
grant execute on function public.my_batch_board() to authenticated;
