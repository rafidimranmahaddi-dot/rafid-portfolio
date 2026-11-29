-- Rafid Imran Mahaddi portfolio — Supabase schema
-- Run this in your Supabase project's SQL Editor, then follow the setup notes below.

create extension if not exists pgcrypto;

-- 1. Admin allowlist: only emails in this table can edit content.
create table if not exists public.admin_allowlist (
  email text primary key,
  created_at timestamptz not null default now()
);

-- Site owner. This email is public on the site; it only grants edit access
-- after the matching Supabase Auth user signs in.
insert into public.admin_allowlist (email)
values ('rafidimranmahaddi@gmail.com')
on conflict (email) do nothing;

alter table public.admin_allowlist enable row level security;

-- Security definer helper used by RLS policies.
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_allowlist
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 2. Single JSON document that stores all editable site content.
create table if not exists public.portfolio_content (
  id integer primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.portfolio_content (id, data)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

alter table public.portfolio_content enable row level security;

drop policy if exists "Public can read portfolio content" on public.portfolio_content;
create policy "Public can read portfolio content"
on public.portfolio_content for select
to anon, authenticated
using (true);

drop policy if exists "Admins can insert portfolio content" on public.portfolio_content;
create policy "Admins can insert portfolio content"
on public.portfolio_content for insert
to authenticated
with check (public.is_admin());

drop policy if exists "Admins can update portfolio content" on public.portfolio_content;
create policy "Admins can update portfolio content"
on public.portfolio_content for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 3. Uploaded media metadata. Files themselves live in Storage.
create table if not exists public.portfolio_media (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  size bigint not null default 0,
  url text not null,
  path text not null,
  created_at timestamptz not null default now()
);

alter table public.portfolio_media enable row level security;

drop policy if exists "Public can read portfolio media metadata" on public.portfolio_media;
create policy "Public can read portfolio media metadata"
on public.portfolio_media for select
to anon, authenticated
using (true);

drop policy if exists "Admins can insert portfolio media metadata" on public.portfolio_media;
create policy "Admins can insert portfolio media metadata"
on public.portfolio_media for insert
to authenticated
with check (public.is_admin());

drop policy if exists "Admins can delete portfolio media metadata" on public.portfolio_media;
create policy "Admins can delete portfolio media metadata"
on public.portfolio_media for delete
to authenticated
using (public.is_admin());

-- 4. Public storage bucket for uploaded files.
insert into storage.buckets (id, name, public)
values ('portfolio-media', 'portfolio-media', true)
on conflict (id) do nothing;

drop policy if exists "Public can read portfolio media files" on storage.objects;
create policy "Public can read portfolio media files"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'portfolio-media');

drop policy if exists "Admins can upload portfolio media files" on storage.objects;
create policy "Admins can upload portfolio media files"
on storage.objects for insert
to authenticated
with check (bucket_id = 'portfolio-media' and public.is_admin());

drop policy if exists "Admins can update portfolio media files" on storage.objects;
create policy "Admins can update portfolio media files"
on storage.objects for update
to authenticated
using (bucket_id = 'portfolio-media' and public.is_admin())
with check (bucket_id = 'portfolio-media' and public.is_admin());

drop policy if exists "Admins can delete portfolio media files" on storage.objects;
create policy "Admins can delete portfolio media files"
on storage.objects for delete
to authenticated
using (bucket_id = 'portfolio-media' and public.is_admin());

-- 5. Grants.
grant usage on schema public to anon, authenticated;

grant select on public.portfolio_content to anon, authenticated;
grant insert, update, delete on public.portfolio_content to authenticated;

grant select on public.portfolio_media to anon, authenticated;
grant insert, delete on public.portfolio_media to authenticated;

grant select on public.admin_allowlist to authenticated;

-- SETUP NOTES
-- 1. In Supabase Dashboard -> Authentication -> Providers, enable Email.
-- 2. In Authentication -> Users, add an admin user with email rafidimranmahaddi@gmail.com and a password.
--    The allowlist entry above is inserted automatically when this script runs.
--    To add another admin later: insert into public.admin_allowlist (email) values ('their@email.com');
-- 3. In the admin page -> Data & backend, choose Supabase and paste the Project URL + public anon key.
-- 4. Save, reload the admin page, click "Test connection", then sign in.
