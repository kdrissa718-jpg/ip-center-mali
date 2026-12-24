-- Run after formation_learning.sql. Practical files stay private and are shared
-- only with their student, active admins, and teachers managing the formation.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('formation-submissions', 'formation-submissions', false, 20971520, null)
on conflict (id) do update set
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = null;

drop policy if exists "Students upload own formation submissions" on storage.objects;
create policy "Students upload own formation submissions"
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'formation-submissions'
        and (storage.foldername(name))[1] = auth.uid()::text
        and public.dashboard_user_is_active()
        and public.dashboard_user_role() = 'student'
        and exists (
            select 1 from public.student_formation_access access
            join public.formation_lessons lesson
              on lesson.formation_id = access.formation_id
            where access.student_id = auth.uid()
              and access.formation_id = (storage.foldername(name))[2]
              and lesson.id::text = (storage.foldername(name))[3]
        )
    );

drop policy if exists "Admins upload formation submissions" on storage.objects;
create policy "Admins upload formation submissions"
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'formation-submissions'
        and public.dashboard_user_is_active()
        and public.dashboard_user_role() = 'admin'
        and exists (
            select 1 from public.student_formation_access access
            join public.formation_lessons lesson
              on lesson.formation_id = access.formation_id
            where access.student_id::text = (storage.foldername(name))[1]
              and access.formation_id = (storage.foldername(name))[2]
              and lesson.id::text = (storage.foldername(name))[3]
        )
    );

drop policy if exists "Students and formation staff read submissions" on storage.objects;
create policy "Students and formation staff read submissions"
    on storage.objects for select to authenticated
    using (
        bucket_id = 'formation-submissions'
        and public.dashboard_user_is_active()
        and (
            (storage.foldername(name))[1] = auth.uid()::text
            or public.dashboard_user_role() = 'admin'
            or (
                public.dashboard_user_role() = 'teacher'
                and public.teacher_can_manage_formation((storage.foldername(name))[2])
            )
        )
    );
