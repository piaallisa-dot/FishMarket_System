-- =====================================================
-- FishMarket Connect: shared fish prices (all 26 fish x 4 markets)
-- Paste in Supabase > SQL Editor > New query > Run (once)
-- =====================================================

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
