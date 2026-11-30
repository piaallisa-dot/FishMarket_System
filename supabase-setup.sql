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
