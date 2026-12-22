-- Run after dashboard-data.sql to store user telephone numbers in profiles.
alter table public.profiles
    add column if not exists phone text;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    requested_role text;
    telephone text;
begin
    requested_role := case
        when new.raw_app_meta_data ->> 'role' in ('admin', 'teacher', 'student')
            then new.raw_app_meta_data ->> 'role'
        when new.raw_user_meta_data ->> 'role' = 'teacher' then 'teacher'
        else 'student'
    end;
    telephone := nullif(btrim(new.raw_user_meta_data ->> 'telephone'), '');

    if telephone is null then
        raise exception 'Le numéro de téléphone est obligatoire.';
    end if;

    insert into public.profiles (id, email, full_name, phone, role)
    values (
        new.id,
        coalesce(new.email, ''),
        coalesce(new.raw_user_meta_data ->> 'nom', new.raw_user_meta_data ->> 'name', ''),
        telephone,
        requested_role
    )
    on conflict (id) do update
    set email = excluded.email,
        full_name = case
            when excluded.full_name <> '' then excluded.full_name
            else public.profiles.full_name
        end,
        phone = coalesce(excluded.phone, public.profiles.phone);

    return new;
end;
$$;

create or replace function public.sync_profile_role_from_trusted_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    trusted_role text := new.raw_app_meta_data ->> 'role';
begin
    if trusted_role is null
       or trusted_role not in ('admin', 'teacher', 'student') then
        return new;
    end if;

    insert into public.profiles (id, email, full_name, phone, role)
    values (
        new.id,
        coalesce(new.email, ''),
        coalesce(new.raw_user_meta_data ->> 'nom',
                 new.raw_user_meta_data ->> 'name', ''),
        nullif(btrim(new.raw_user_meta_data ->> 'telephone'), ''),
        trusted_role
    )
    on conflict (id) do update
       set email = excluded.email,
           role = excluded.role,
           full_name = case
               when excluded.full_name <> '' then excluded.full_name
               else public.profiles.full_name
           end,
           phone = coalesce(excluded.phone, public.profiles.phone);

    return new;
end;
$$;

update public.profiles profile
   set phone = nullif(btrim(auth_user.raw_user_meta_data ->> 'telephone'), '')
  from auth.users auth_user
 where auth_user.id = profile.id
   and profile.phone is null
   and nullif(btrim(auth_user.raw_user_meta_data ->> 'telephone'), '') is not null;
