-- Run after formation_learning.sql to allow deleting former graders.
alter table public.formation_lesson_progress
    drop constraint if exists formation_lesson_progress_graded_by_fkey;

alter table public.formation_lesson_progress
    add constraint formation_lesson_progress_graded_by_fkey
    foreign key (graded_by) references auth.users(id) on delete set null;
