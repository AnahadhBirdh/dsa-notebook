-- Profile photos. Each student may upload ONE small photo (cropped to 256 × 256 in the browser) to a
-- PRIVATE storage bucket at "<their user id>/avatar". Who can see it follows the same rule as the
-- rest of the profile: you always; classmates only when you are public AND share your score in the
-- same batch (exactly who already sees you on the leaderboard). Nobody else, and no public links:
-- the browser asks for short-lived signed links, which storage only gives when this rule allows.
-- profiles.avatar_url keeps "<user id>/avatar?v=<time>" (the version makes browsers fetch a new photo).

-- 1. The bucket: private, at most 300 kB per file, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 300000, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. Who may see a photo (security definer: reads the batch tables the viewer can't read).
create or replace function public.can_see_avatar(owner_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    owner_folder = auth.uid()::text
    or exists (
      select 1
      from public.batch_members me
      join public.batch_members them on them.batch_code = me.batch_code
      join public.profiles p on p.id = them.user_id and p.is_public
      join public.leaderboard_shares s on s.user_id = them.user_id
      where me.user_id = auth.uid() and them.user_id::text = owner_folder
    )
  );
$$;
revoke all on function public.can_see_avatar(text) from public, anon, authenticated;
grant execute on function public.can_see_avatar(text) to authenticated;

-- 3. Storage rules: read by the rule above; write, replace and delete only your own "<id>/avatar".
drop policy if exists "avatars: read allowed photos" on storage.objects;
drop policy if exists "avatars: upload own photo" on storage.objects;
drop policy if exists "avatars: replace own photo" on storage.objects;
drop policy if exists "avatars: delete own photo" on storage.objects;
create policy "avatars: read allowed photos" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.can_see_avatar((storage.foldername(name))[1]));
create policy "avatars: upload own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar');
create policy "avatars: replace own photo" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar');
create policy "avatars: delete own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar');

-- 4. The profile remembers the photo's path; only its own path can be stored.
update public.profiles set avatar_url = null
  where avatar_url is not null and avatar_url !~ ('^' || id::text || '/avatar\?v=[0-9]{1,16}$');
alter table public.profiles drop constraint if exists profiles_avatar_path;
alter table public.profiles add constraint profiles_avatar_path
  check (avatar_url is null or avatar_url ~ ('^' || id::text || '/avatar\?v=[0-9]{1,16}$'));
grant insert (avatar_url) on public.profiles to authenticated;
grant update (avatar_url) on public.profiles to authenticated;

-- 5. The batch board also returns each classmate's photo path (same people as before).
create or replace function public.my_batch_board()
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (
    select b.batch_code from public.batch_members b where b.user_id = auth.uid()
  ), eligible as (
    select p.id, p.display_name, p.avatar_url, s.practice_account
    from viewer v
    join public.batch_members b on b.batch_code = v.batch_code
    join public.profiles p on p.id = b.user_id and p.is_public
    join public.leaderboard_shares s on s.user_id = b.user_id
  ), people as (
    select e.id, e.display_name, e.avatar_url,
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
        'key', id, 'name', display_name, 'is_you', id = auth.uid(), 'avatar', avatar_url,
        'problems', problems, 'lessons', lessons
      ) order by display_name, id)
      from people
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.my_batch_board() from public, anon, authenticated;
grant execute on function public.my_batch_board() to authenticated;
