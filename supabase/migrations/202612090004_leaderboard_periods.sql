create function public.my_batch_leaderboard_period(score_period text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (
    select b.batch_code from public.batch_members b where b.user_id = auth.uid()
  ), today as (
    select (now() at time zone 'Asia/Kolkata')::date as last_day
  ), period as (
    select last_day, case score_period
      when 'week' then date_trunc('week', last_day::timestamp)::date
      when 'month' then date_trunc('month', last_day::timestamp)::date
    end as first_day from today
  ), eligible as (
    select p.id, p.display_name, s.practice_account
    from viewer v
    join public.batch_members b on b.batch_code = v.batch_code
    join public.profiles p on p.id = b.user_id and p.is_public
    join public.leaderboard_shares s on s.user_id = b.user_id
  ), ranked as (
    select e.id, e.display_name, count(distinct b.problem_id) as solved,
      rank() over (order by count(distinct b.problem_id) desc) as position
    from eligible e
    join public.practice_backup b on b.user_id = e.id and b.practice_account = e.practice_account
    cross join period p
    where b.day between p.first_day and p.last_day
    group by e.id, e.display_name
  )
  select jsonb_build_object(
    'batch', (select batch_code from viewer),
    'sharing', exists(select 1 from eligible where id = auth.uid()),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', display_name, 'solved', solved, 'is_you', id = auth.uid(), 'position', position
      ) order by position, display_name, id)
      from ranked
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.my_batch_leaderboard_period(text) from public, anon, authenticated;
grant execute on function public.my_batch_leaderboard_period(text) to authenticated;
