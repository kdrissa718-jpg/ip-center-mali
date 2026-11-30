-- Run after dashboard-data.sql.
-- Existing and new teacher accounts require an explicit admin approval.
alter table public.profiles
    add column if not exists teacher_approved boolean not null default false;

create or replace function public.dashboard_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and status = 'Actif'
          and (
              role <> 'teacher'
              or teacher_approved
              or public.dashboard_is_admin()
          )
    );
$$;
