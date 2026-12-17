-- ============================================================================
-- THE UNWRITTEN — Supabase setup
-- Run this once in the Supabase SQL editor of a fresh project.
-- Safe to run again: every object is created defensively.
--
-- Security model
--   • The whole site document is a single JSON row in unwritten_content.
--   • Photographs live in the public Storage bucket "unwritten-media".
--   • ANYONE may read (the site is public).
--   • ONLY rows in unwritten_admins may write — enforced by RLS, not by the
--     frontend. The anon key is safe to ship; the service-role key must never
--     be used in the browser or committed.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- tables ---
create table if not exists public.unwritten_content (
  id          text primary key default 'site',
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  constraint unwritten_content_single_row check (id = 'site')
);

create table if not exists public.unwritten_media (
  id          text primary key,
  path        text not null,
  thumb_path  text,
  kind        text not null default 'image',
  width       integer,
  height      integer,
  size        bigint,
  name        text,
  created_at  timestamptz not null default now()
);

create table if not exists public.unwritten_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text,
  created_at  timestamptz not null default now()
);

create index if not exists unwritten_media_created_idx on public.unwritten_media (created_at desc);

-- ------------------------------------------------------------- admin check --
create or replace function public.unwritten_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.unwritten_admins a where a.user_id = auth.uid());
$$;

revoke all on function public.unwritten_is_admin() from public;
grant execute on function public.unwritten_is_admin() to anon, authenticated;

-- -------------------------------------------------------------------- RLS ---
alter table public.unwritten_content enable row level security;
alter table public.unwritten_media enable row level security;
alter table public.unwritten_admins enable row level security;

drop policy if exists "unwritten content is public" on public.unwritten_content;
create policy "unwritten content is public"
  on public.unwritten_content for select
  using (true);

drop policy if exists "unwritten content admin insert" on public.unwritten_content;
create policy "unwritten content admin insert"
  on public.unwritten_content for insert to authenticated
  with check (public.unwritten_is_admin());

drop policy if exists "unwritten content admin update" on public.unwritten_content;
create policy "unwritten content admin update"
  on public.unwritten_content for update to authenticated
  using (public.unwritten_is_admin())
  with check (public.unwritten_is_admin());

drop policy if exists "unwritten content admin delete" on public.unwritten_content;
create policy "unwritten content admin delete"
  on public.unwritten_content for delete to authenticated
  using (public.unwritten_is_admin());

drop policy if exists "unwritten media is public" on public.unwritten_media;
create policy "unwritten media is public"
  on public.unwritten_media for select
  using (true);

drop policy if exists "unwritten media admin write" on public.unwritten_media;
create policy "unwritten media admin write"
  on public.unwritten_media for insert to authenticated
  with check (public.unwritten_is_admin());

drop policy if exists "unwritten media admin update" on public.unwritten_media;
create policy "unwritten media admin update"
  on public.unwritten_media for update to authenticated
  using (public.unwritten_is_admin())
  with check (public.unwritten_is_admin());

drop policy if exists "unwritten media admin delete" on public.unwritten_media;
create policy "unwritten media admin delete"
  on public.unwritten_media for delete to authenticated
  using (public.unwritten_is_admin());

-- Admins can see the allow-list; nobody else can.
drop policy if exists "unwritten admins read" on public.unwritten_admins;
create policy "unwritten admins read"
  on public.unwritten_admins for select to authenticated
  using (public.unwritten_is_admin());

-- ---------------------------------------------------------------- storage ---
insert into storage.buckets (id, name, public, file_size_limit)
values ('unwritten-media', 'unwritten-media', true, 52428800)
on conflict (id) do update set public = true;

drop policy if exists "unwritten storage public read" on storage.objects;
create policy "unwritten storage public read"
  on storage.objects for select
  using (bucket_id = 'unwritten-media');

drop policy if exists "unwritten storage admin insert" on storage.objects;
create policy "unwritten storage admin insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'unwritten-media' and public.unwritten_is_admin());

drop policy if exists "unwritten storage admin update" on storage.objects;
create policy "unwritten storage admin update"
  on storage.objects for update to authenticated
  using (bucket_id = 'unwritten-media' and public.unwritten_is_admin());

drop policy if exists "unwritten storage admin delete" on storage.objects;
create policy "unwritten storage admin delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'unwritten-media' and public.unwritten_is_admin());

-- ============================================================================
-- ONE LAST STEP — make yourself an admin
--
-- 1. Authentication → Users → "Add user" (use "Create new user", set a
--    password, and confirm the email if confirmation is enabled).
-- 2. Run the statement below with that email address:
--
--    insert into public.unwritten_admins (user_id, email)
--    select id, email from auth.users where email = 'you@example.com'
--    on conflict (user_id) do nothing;
--
-- 3. Sign in on the website with the "Owner sign in" button.
-- ============================================================================
