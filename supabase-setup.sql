-- =====================================================
-- FishMarket Connect: Buyer / Seller accounts + verification
-- Paste this whole file in Supabase > SQL Editor > New query > Run
-- (Run it once. Your "reports" table from before is kept.)
-- =====================================================

-- 1) Accounts for buyers and sellers
create table if not exists public.app_users (
  id bigint generated always as identity primary key,
  role text not null check (role in ('buyer', 'seller')),
  username text not null unique,
  email text not null unique,
  password_hash text not null,          -- never the real password
  full_name text not null,
  phone text not null,
  municipality text not null,
  barangay text,
  business_name text,                   -- buyer: store / casa / restaurant (optional)
  fishr_number text,                    -- seller: BFAR FishR registration no.
  boat_name text,                       -- seller: boat name (optional)
  association text,                     -- seller: fisherfolk association (optional)
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  admin_note text,                      -- reason when rejected
  verified_at timestamptz,
  created_at timestamptz default now()
);

-- 2) Link each catch report to the seller who posted it
alter table public.reports
  add column if not exists seller_id bigint references public.app_users(id) on delete set null;

alter table public.reports
  add column if not exists is_available boolean not null default true;

-- 3) Allow the backend to read and write the accounts table
alter table public.app_users enable row level security;

drop policy if exists "demo access" on public.app_users;
create policy "demo access" on public.app_users
  for all to anon using (true) with check (true);

-- 4) Photos of the catch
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

-- =====================================================
-- 5) December update (fish list, contact no., valid ID, forgot password)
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
