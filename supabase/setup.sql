-- Run once in the SQL editor of the user's Supabase project.
-- Rows in schedules are public because the calendar itself is public.
create table if not exists public.schedules (
  id text primary key,
  title text not null check (length(title) between 1 and 120),
  date date not null,
  class_tag text not null check (class_tag in ('공통', '2반', '7반', '9반', '13반')),
  category text not null check (category in ('학사 일정', '수행평가 및 과제', '준비물 및 제출 안내', '학급 행사', '기타 공지', '시험', '준비물 및 출력물 검사')),
  description text not null,
  subject text,
  image_url text not null default '',
  updated_at timestamptz not null default now(),
  sample boolean not null default false
);

create table if not exists public.calendar_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.schedules enable row level security;
alter table public.calendar_admins enable row level security;
revoke all on public.schedules from anon, authenticated;
revoke all on public.calendar_admins from anon, authenticated;
grant select on public.schedules to anon, authenticated;
grant insert, update, delete on public.schedules to authenticated;
grant select on public.calendar_admins to authenticated;

drop policy if exists "public reads schedules" on public.schedules;
create policy "public reads schedules" on public.schedules for select to anon, authenticated using (true);
drop policy if exists "admin reads own membership" on public.calendar_admins;
create policy "admin reads own membership" on public.calendar_admins for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "admins insert schedules" on public.schedules;
create policy "admins insert schedules" on public.schedules for insert to authenticated with check (exists (select 1 from public.calendar_admins where user_id = (select auth.uid())));
drop policy if exists "admins update schedules" on public.schedules;
create policy "admins update schedules" on public.schedules for update to authenticated using (exists (select 1 from public.calendar_admins where user_id = (select auth.uid()))) with check (exists (select 1 from public.calendar_admins where user_id = (select auth.uid())));
drop policy if exists "admins delete schedules" on public.schedules;
create policy "admins delete schedules" on public.schedules for delete to authenticated using (exists (select 1 from public.calendar_admins where user_id = (select auth.uid())));
