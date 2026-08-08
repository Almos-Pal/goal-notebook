-- Run in Supabase SQL Editor after schema.sql
-- Push tokens, storage, cloud enforcement support

alter table public.profiles
  add column if not exists expo_push_token text,
  add column if not exists push_updated_at timestamptz;

alter table public.captures
  add column if not exists storage_path text;

-- Private bucket for plan/proof photos
insert into storage.buckets (id, name, public)
values ('captures', 'captures', false)
on conflict (id) do nothing;

drop policy if exists "captures_storage_select_own" on storage.objects;
drop policy if exists "captures_storage_insert_own" on storage.objects;
drop policy if exists "captures_storage_update_own" on storage.objects;
drop policy if exists "captures_storage_delete_own" on storage.objects;

create policy "captures_storage_select_own" on storage.objects
  for select using (
    bucket_id = 'captures' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "captures_storage_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'captures' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "captures_storage_update_own" on storage.objects
  for update using (
    bucket_id = 'captures' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "captures_storage_delete_own" on storage.objects
  for delete using (
    bucket_id = 'captures' and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Allow service role full access via edge functions (bypasses RLS by default)
