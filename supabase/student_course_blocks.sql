-- Run after dashboard-data.sql and course_availability.sql.
-- Adds per-student course blocks without changing the existing global is_open controls.
create table if not exists public.student_course_blocks (
    student_id uuid not null references auth.users(id) on delete cascade,
    course_id text not null,
    created_at timestamptz not null default now(),
    primary key (student_id, course_id)
);

alter table public.student_course_blocks enable row level security;
revoke all on public.student_course_blocks from public, anon, authenticated;
grant select on public.student_course_blocks to authenticated;

drop policy if exists "Admins read student course blocks"
    on public.student_course_blocks;
create policy "Admins read student course blocks"
    on public.student_course_blocks for select to authenticated
    using (
        public.dashboard_user_is_active()
        and public.dashboard_is_admin()
    );

create or replace function public.student_course_is_blocked(
    p_student_id uuid,
    p_course_id text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select case
        when p_student_id is null or p_course_id is null then false
        when p_student_id = auth.uid()
          or (
              public.dashboard_user_is_active()
              and public.dashboard_is_admin()
          )
        then exists (
            select 1
            from public.student_course_blocks blocked_course
            where blocked_course.student_id = p_student_id
              and blocked_course.course_id = p_course_id
        )
        else false
    end;
$$;

revoke all on function public.student_course_is_blocked(uuid, text)
    from public, anon;
grant execute on function public.student_course_is_blocked(uuid, text)
    to authenticated;

create or replace function public.admin_set_student_course_block(
    p_student_id uuid,
    p_course_id text,
    p_is_blocked boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null
       or not public.dashboard_user_is_active()
       or not public.dashboard_is_admin() then
        raise exception 'Seul un administrateur actif peut modifier les blocages individuels.';
    end if;
    if p_student_id is null or p_course_id is null
       or length(btrim(p_course_id)) = 0 or p_is_blocked is null then
        raise exception 'Étudiant, cours et état du blocage requis.';
    end if;
    if not exists (
        select 1
        from public.profiles profile
        where profile.id = p_student_id
          and profile.role = 'student'
    ) then
        raise exception 'Étudiant introuvable.';
    end if;
    if not exists (
        select 1
        from public.cours course
        where course.id::text = p_course_id
    ) then
        raise exception 'Cours introuvable.';
    end if;

    if p_is_blocked then
        insert into public.student_course_blocks (student_id, course_id)
        values (p_student_id, p_course_id)
        on conflict (student_id, course_id) do nothing;
    else
        delete from public.student_course_blocks
        where student_id = p_student_id
          and course_id = p_course_id;
    end if;
end;
$$;

revoke all on function public.admin_set_student_course_block(uuid, text, boolean)
    from public, anon;
grant execute on function public.admin_set_student_course_block(uuid, text, boolean)
    to authenticated;

drop policy if exists "Active users read published or owned courses"
    on public.cours;
create policy "Active users read published or owned courses"
    on public.cours for select to authenticated
    using (
        public.dashboard_is_admin()
        or (
            public.dashboard_user_is_active()
            and (status = 'Publié' or professor_id = auth.uid())
            and (
                public.dashboard_user_role() <> 'student'
                or not public.student_course_is_blocked(auth.uid(), id::text)
            )
        )
    );

drop policy if exists "Students manage own course access"
    on public.student_course_access;
create policy "Students manage own course access"
    on public.student_course_access for all to authenticated
    using (
        student_id = auth.uid()
        and public.dashboard_user_is_active()
        and public.dashboard_user_role() = 'student'
        and not public.student_course_is_blocked(student_id, course_id)
    )
    with check (
        student_id = auth.uid()
        and public.dashboard_user_is_active()
        and public.dashboard_user_role() = 'student'
        and not public.student_course_is_blocked(student_id, course_id)
        and exists (
            select 1
            from public.cours course
            where course.id::text = course_id
              and course.status = 'Publié'
              and course.is_open
        )
    );

drop policy if exists "Students create own questions"
    on public.student_questions;
create policy "Students create own questions"
    on public.student_questions for insert to authenticated
    with check (
        student_id = auth.uid()
        and public.dashboard_user_is_active()
        and public.dashboard_user_role() = 'student'
        and (
            (course_id is null and teacher_id is null)
            or (teacher_id is null and course_id like 'formation-%')
            or exists (
                select 1
                from public.cours course
                where course.id::text = course_id
                  and course.professor_id is not distinct from teacher_id
                  and course.status = 'Publié'
                  and course.is_open
                  and not public.student_course_is_blocked(auth.uid(), course_id)
            )
        )
    );

create or replace function public.prevent_closed_course_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1
        from public.cours course
        where course.id::text = new.course_id
          and (course.status <> 'Publié' or not course.is_open)
    ) then
        raise exception 'Ce cours est fermé. Les exercices ne peuvent plus être envoyés.';
    end if;

    if new.student_id = auth.uid()
       and public.student_course_is_blocked(new.student_id, new.course_id) then
        raise exception 'L’accès à ce cours est bloqué pour cet étudiant.';
    end if;

    return new;
end;
$$;

drop trigger if exists prevent_closed_course_submission
    on public.exercise_submissions;
create trigger prevent_closed_course_submission
before insert or update on public.exercise_submissions
for each row execute function public.prevent_closed_course_submission();

create or replace function public.get_formation_playlist(p_formation_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    target_formation public.formations%rowtype;
    v_current_role text := public.dashboard_user_role();
    course_items jsonb;
    lesson_items jsonb;
begin
    if auth.uid() is null or not public.dashboard_user_is_active()
       or v_current_role not in ('admin', 'teacher', 'student') then
        raise exception 'Connectez-vous avec un compte actif pour afficher cette playlist.';
    end if;

    select formation.* into target_formation
    from public.formations formation
    where formation.id::text = p_formation_id;
    if not found then
        raise exception 'Formation introuvable.';
    end if;
    if v_current_role = 'teacher'
       and not public.teacher_can_manage_formation(p_formation_id) then
        raise exception 'Cette playlist ne fait pas partie de vos formations.';
    end if;
    if v_current_role = 'student' and not target_formation.is_open then
        return jsonb_build_object('is_open', false, 'courses', '[]'::jsonb, 'lessons', '[]'::jsonb);
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
        'id', course.id,
        'title', course.title,
        'teacher', course.teacher,
        'is_open', course.is_open and not course_access.is_blocked,
        'video_url', case
            when course.is_open and not course_access.is_blocked
                then course.video_url
            else null
        end,
        'youtube_url', case
            when course.is_open and not course_access.is_blocked
                then course.youtube_url
            else null
        end,
        'pdf_url', case
            when course.is_open and not course_access.is_blocked
                then course.pdf_url
            else null
        end
    ) order by course.created_at, course.title), '[]'::jsonb)
      into course_items
      from public.cours course
      cross join lateral (
          select v_current_role = 'student'
              and public.student_course_is_blocked(auth.uid(), course.id::text)
              as is_blocked
      ) course_access
     where course.formation_id::text = p_formation_id
       and course.status = 'Publié';

    select coalesce(jsonb_agg(jsonb_build_object(
        'id', lesson.id,
        'title', lesson.title,
        'video_url', lesson.video_url,
        'position', lesson.position
    ) order by lesson.position), '[]'::jsonb)
      into lesson_items
      from public.formation_lessons lesson
     where lesson.formation_id = p_formation_id;

    return jsonb_build_object(
        'is_open', target_formation.is_open,
        'courses', course_items,
        'lessons', lesson_items
    );
end;
$$;

revoke all on function public.get_formation_playlist(text) from public, anon;
grant execute on function public.get_formation_playlist(text) to authenticated;
