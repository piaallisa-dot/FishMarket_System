-- =====================================================
-- FishMarket Connect: photos of the seller's catch
-- Paste this in Supabase > SQL Editor > New query > Run (once)
-- =====================================================

-- 1) Each catch report can have one photo
alter table public.reports
  add column if not exists photo_url text;

-- 2) A public storage folder ("bucket") for the photos
insert into storage.buckets (id, name, public)
values ('catch-photos', 'catch-photos', true)
on conflict (id) do update set public = true;

-- 3) Allow the backend to upload, read and delete photos in that bucket
drop policy if exists "catch photos read" on storage.objects;
create policy "catch photos read" on storage.objects
  for select to anon using (bucket_id = 'catch-photos');

drop policy if exists "catch photos upload" on storage.objects;
create policy "catch photos upload" on storage.objects
  for insert to anon with check (bucket_id = 'catch-photos');

drop policy if exists "catch photos delete" on storage.objects;
create policy "catch photos delete" on storage.objects
  for delete to anon using (bucket_id = 'catch-photos');
