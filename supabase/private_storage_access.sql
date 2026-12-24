-- Run after dashboard-data.sql, formation_storage.sql, course_availability.sql,
-- formation_learning.sql, and student_course_blocks.sql. Students retain free
-- access to open courses and formations; anonymous visitors cannot read files.

update storage.buckets
   set public = false
 where id in ('course-files', 'formation-files');

drop policy if exists "Public can read course files" on storage.objects;
drop policy if exists "Active users read authorized course files" on storage.objects;
drop policy if exists "Public can read formation files" on storage.objects;
drop policy if exists "Active users read authorized formation files" on storage.objects;

create or replace function public.dashboard_can_read_course_file(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.dashboard_user_is_active()
       and (
           (
               public.dashboard_user_role() = 'student'
               and exists (
                   select 1
                   from public.cours course
                   where course.status = 'Publié'
                     and course.is_open
                     and not public.student_course_is_blocked(auth.uid(), course.id::text)
                     and (
                         position(p_object_name in coalesce(course.thumbnail_url, '')) > 0
                         or position(p_object_name in coalesce(course.video_url, '')) > 0
                         or position(p_object_name in coalesce(course.pdf_url, '')) > 0
                     )
               )
           )
           or (
               public.dashboard_user_role() = 'teacher'
               and exists (
                   select 1
                   from public.cours course
                   where (course.status = 'Publié' or course.professor_id = auth.uid())
                     and (
                         position(p_object_name in coalesce(course.thumbnail_url, '')) > 0
                         or position(p_object_name in coalesce(course.video_url, '')) > 0
                         or position(p_object_name in coalesce(course.pdf_url, '')) > 0
                     )
               )
           )
       );
$$;

revoke all on function public.dashboard_can_read_course_file(text) from public, anon;
grant execute on function public.dashboard_can_read_course_file(text) to authenticated;

create or replace function public.dashboard_can_read_formation_file(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.dashboard_user_is_active()
       and (
           (
               public.dashboard_user_role() = 'student'
               and (
                   exists (
                       select 1
                       from public.formations formation
                       where formation.is_open
                         and (
                             position(p_object_name in coalesce(formation.couverture_url, '')) > 0
                             or position(p_object_name in coalesce(formation.video_url, '')) > 0
                             or position(p_object_name in coalesce(formation.pdf_url, '')) > 0
                         )
                   )
                   or exists (
                       select 1
                       from public.formation_lessons lesson
                       join public.formations formation
                         on formation.id::text = lesson.formation_id
                       where formation.is_open
                         and position(p_object_name in coalesce(lesson.video_url, '')) > 0
                   )
               )
           )
           or (
               public.dashboard_user_role() = 'teacher'
               and (
                   exists (
                       select 1
                       from public.formations formation
                       where position(p_object_name in coalesce(formation.couverture_url, '')) > 0
                          or position(p_object_name in coalesce(formation.video_url, '')) > 0
                          or position(p_object_name in coalesce(formation.pdf_url, '')) > 0
                   )
                   or exists (
                       select 1
                       from public.formation_lessons lesson
                       where position(p_object_name in coalesce(lesson.video_url, '')) > 0
                   )
               )
           )
       );
$$;

revoke all on function public.dashboard_can_read_formation_file(text) from public, anon;
grant execute on function public.dashboard_can_read_formation_file(text) to authenticated;

create policy "Active users read authorized course files"
    on storage.objects for select to authenticated
    using (
        bucket_id = 'course-files'
        and public.dashboard_user_is_active()
        and (
            public.dashboard_is_admin()
            or (
                public.dashboard_user_role() = 'teacher'
                and (storage.foldername(name))[1] = auth.uid()::text
            )
            or public.dashboard_can_read_course_file(name)
        )
    );

create policy "Active users read authorized formation files"
    on storage.objects for select to authenticated
    using (
        bucket_id = 'formation-files'
        and public.dashboard_user_is_active()
        and (
            public.dashboard_is_admin()
            or (
                public.dashboard_user_role() = 'teacher'
                and (storage.foldername(name))[1] = 'formations'
                and (storage.foldername(name))[2] = auth.uid()::text
            )
            or public.dashboard_can_read_formation_file(name)
        )
    );

drop policy if exists "Teachers update own course files" on storage.objects;
create policy "Teachers update own course files"
    on storage.objects for update to authenticated
    using (
        bucket_id = 'course-files'
        and (
            (
                (storage.foldername(name))[1] = auth.uid()::text
                and public.dashboard_user_role() = 'teacher'
                and public.dashboard_user_is_active()
            )
            or (
                public.dashboard_is_admin()
                and public.dashboard_user_is_active()
            )
        )
    )
    with check (
        bucket_id = 'course-files'
        and (
            (
                (storage.foldername(name))[1] = auth.uid()::text
                and public.dashboard_user_role() = 'teacher'
                and public.dashboard_user_is_active()
            )
            or (
                public.dashboard_is_admin()
                and public.dashboard_user_is_active()
            )
        )
    );

drop policy if exists "Teachers delete own course files" on storage.objects;
create policy "Teachers delete own course files"
    on storage.objects for delete to authenticated
    using (
        bucket_id = 'course-files'
        and (
            (
                (storage.foldername(name))[1] = auth.uid()::text
                and public.dashboard_user_role() = 'teacher'
                and public.dashboard_user_is_active()
            )
            or (
                public.dashboard_is_admin()
                and public.dashboard_user_is_active()
            )
        )
    );
