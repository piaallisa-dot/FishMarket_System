-- =====================================================
-- FishMarket Connect: December update
-- Paste this whole file in Supabase > SQL Editor > New query > Run (once)
--   1) 26 fish species
--   2) Contact number on each catch report (Call / Text for buyers)
--   3) Valid fisherfolk ID for seller verification
--   4) Forgot password codes
-- =====================================================

-- 1) FISH SPECIES ---------------------------------------------------
create table if not exists public.fish_species (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order int not null default 0,
  is_active boolean not null default true
);

insert into public.fish_species (sort_order, name) values
  (1,  'Bangus'),
  (2,  'Tilapia'),
  (3,  'Tambakol'),
  (4,  'Tulingan'),
  (5,  'Galunggong'),
  (6,  'Alumahan'),
  (7,  'Lapu-lapu'),
  (8,  'Dalagang-bukid'),
  (9,  'Dilis'),
  (10, 'Talakitok'),
  (11, 'Bisugo'),
  (12, 'Tanigue'),
  (13, 'Tamban'),
  (14, 'Hasa-hasa'),
  (15, 'Matangbaka'),
  (16, 'Bolador'),
  (17, 'Salay-salay'),
  (18, 'Espada'),
  (19, 'Bonito'),
  (20, 'Saramulyete'),
  (21, 'Tunsoy'),
  (22, 'Pusit'),
  (23, 'Hito'),
  (24, 'Dalag'),
  (25, 'Carp'),
  (26, 'Biya')
on conflict (name) do update set sort_order = excluded.sort_order, is_active = true;

alter table public.fish_species enable row level security;
drop policy if exists "demo access" on public.fish_species;
create policy "demo access" on public.fish_species
  for all to anon using (true) with check (true);

-- 2) CONTACT NUMBER ON REPORTS -------------------------------------
alter table public.reports
  add column if not exists contact_phone text;

-- 3) VALID ID FOR SELLERS ------------------------------------------
alter table public.app_users add column if not exists id_type text;
alter table public.app_users add column if not exists id_image_path text;
alter table public.app_users add column if not exists id_submitted_at timestamptz;

-- PRIVATE bucket: ID pictures can only be opened by the admin
-- through short-lived links made by the backend.
insert into storage.buckets (id, name, public)
values ('seller-ids', 'seller-ids', false)
on conflict (id) do update set public = false;

drop policy if exists "seller ids read" on storage.objects;
create policy "seller ids read" on storage.objects
  for select to anon using (bucket_id = 'seller-ids');

drop policy if exists "seller ids upload" on storage.objects;
create policy "seller ids upload" on storage.objects
  for insert to anon with check (bucket_id = 'seller-ids');

drop policy if exists "seller ids delete" on storage.objects;
create policy "seller ids delete" on storage.objects
  for delete to anon using (bucket_id = 'seller-ids');

-- 4) FORGOT PASSWORD -----------------------------------------------
alter table public.app_users add column if not exists reset_code_hash text;
alter table public.app_users add column if not exists reset_expires_at timestamptz;
alter table public.app_users add column if not exists reset_attempts int not null default 0;
