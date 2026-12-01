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

-- 5) FISH PRICES (shared by admin and users) -------------------------
create table if not exists public.fish_prices (
  id bigint generated always as identity primary key,
  fish text not null,
  market text not null,
  price numeric check (price is null or price > 0),
  source text,
  updated_at timestamptz,  -- set when the admin changes a price
  unique (fish, market)
);

-- If fish_prices already exists from the first setup, bring it up to date
alter table public.fish_prices add column if not exists source text;
alter table public.fish_prices add column if not exists updated_at timestamptz;
alter table public.fish_prices alter column price drop not null;
alter table public.fish_prices alter column updated_at drop default;
create unique index if not exists fish_prices_fish_market_key on public.fish_prices (fish, market);

-- Starting reference prices (per kg). The admin updates them in the Admin Portal.
insert into public.fish_prices (fish, market, price, source, updated_at) values
  ('Bangus', 'Mamburao', 230, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bangus', 'Sablayan', 230, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bangus', 'San Jose', 230, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bangus', 'Batangas', 230, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tilapia', 'Mamburao', 162, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tilapia', 'Sablayan', 162, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tilapia', 'San Jose', 162, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tilapia', 'Batangas', 162, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tambakol', 'Mamburao', 268, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tambakol', 'Sablayan', 268, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tambakol', 'San Jose', 268, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tambakol', 'Batangas', 268, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tulingan', 'Mamburao', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tulingan', 'Sablayan', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tulingan', 'San Jose', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tulingan', 'Batangas', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Galunggong', 'Mamburao', 239, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Galunggong', 'Sablayan', 239, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Galunggong', 'San Jose', 239, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Galunggong', 'Batangas', 220, 'PSA Batangas · Aug 2026', null),
  ('Alumahan', 'Mamburao', 285, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Alumahan', 'Sablayan', 285, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Alumahan', 'San Jose', 285, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Alumahan', 'Batangas', 285, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Lapu-lapu', 'Mamburao', 500, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Lapu-lapu', 'Sablayan', 500, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Lapu-lapu', 'San Jose', 500, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Lapu-lapu', 'Batangas', 500, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalagang-bukid', 'Mamburao', 330, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalagang-bukid', 'Sablayan', 330, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalagang-bukid', 'San Jose', 330, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalagang-bukid', 'Batangas', 330, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dilis', 'Mamburao', 200, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Dilis', 'Sablayan', 200, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Dilis', 'San Jose', 200, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Dilis', 'Batangas', 200, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Talakitok', 'Mamburao', 400, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Talakitok', 'Sablayan', 400, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Talakitok', 'San Jose', 400, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Talakitok', 'Batangas', 400, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Bisugo', 'Mamburao', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Bisugo', 'Sablayan', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Bisugo', 'San Jose', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Bisugo', 'Batangas', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Tanigue', 'Mamburao', 450, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Tanigue', 'Sablayan', 450, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Tanigue', 'San Jose', 450, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Tanigue', 'Batangas', 450, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Tamban', 'Mamburao', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tamban', 'Sablayan', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tamban', 'San Jose', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Tamban', 'Batangas', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Hasa-hasa', 'Mamburao', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hasa-hasa', 'Sablayan', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hasa-hasa', 'San Jose', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hasa-hasa', 'Batangas', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Matangbaka', 'Mamburao', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Matangbaka', 'Sablayan', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Matangbaka', 'San Jose', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Matangbaka', 'Batangas', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Bolador', 'Mamburao', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Bolador', 'Sablayan', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Bolador', 'San Jose', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Bolador', 'Batangas', 200, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Salay-salay', 'Mamburao', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka', null),
  ('Salay-salay', 'Sablayan', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka', null),
  ('Salay-salay', 'San Jose', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka', null),
  ('Salay-salay', 'Batangas', 280, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally) · same group as matangbaka', null),
  ('Espada', 'Mamburao', null, 'No official price yet · admin to update', null),
  ('Espada', 'Sablayan', null, 'No official price yet · admin to update', null),
  ('Espada', 'San Jose', null, 'No official price yet · admin to update', null),
  ('Espada', 'Batangas', null, 'No official price yet · admin to update', null),
  ('Bonito', 'Mamburao', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bonito', 'Sablayan', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bonito', 'San Jose', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Bonito', 'Batangas', 186, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Saramulyete', 'Mamburao', 355, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Saramulyete', 'Sablayan', 355, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Saramulyete', 'San Jose', 355, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Saramulyete', 'Batangas', 355, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Tunsoy', 'Mamburao', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban', null),
  ('Tunsoy', 'Sablayan', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban', null),
  ('Tunsoy', 'San Jose', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban', null),
  ('Tunsoy', 'Batangas', 134, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026 · same group as tamban', null),
  ('Pusit', 'Mamburao', 351, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Pusit', 'Sablayan', 351, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Pusit', 'San Jose', 351, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Pusit', 'Batangas', 351, 'DA Bantay Presyo · Luzon average, Oct–Nov 2026', null),
  ('Hito', 'Mamburao', 220, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hito', 'Sablayan', 220, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hito', 'San Jose', 220, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Hito', 'Batangas', 220, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalag', 'Mamburao', 300, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalag', 'Sablayan', 300, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalag', 'San Jose', 300, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Dalag', 'Batangas', 300, 'BFAR market report · Dec 2025–Jan 2026 (confirm locally)', null),
  ('Carp', 'Mamburao', null, 'No official price yet · admin to update', null),
  ('Carp', 'Sablayan', null, 'No official price yet · admin to update', null),
  ('Carp', 'San Jose', null, 'No official price yet · admin to update', null),
  ('Carp', 'Batangas', null, 'No official price yet · admin to update', null),
  ('Biya', 'Mamburao', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Biya', 'Sablayan', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Biya', 'San Jose', 300, 'BFAR market report · 2025, older data (confirm locally)', null),
  ('Biya', 'Batangas', 300, 'BFAR market report · 2025, older data (confirm locally)', null)
on conflict (fish, market) do nothing;

alter table public.fish_prices enable row level security;
drop policy if exists "demo access" on public.fish_prices;
create policy "demo access" on public.fish_prices
  for all to anon using (true) with check (true);
