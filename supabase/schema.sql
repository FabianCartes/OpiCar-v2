-- Tabla de catálogo de vehículos, poblada desde la Tasación Fiscal de Vehículos del SII.
-- Correr esto en el SQL Editor de Supabase.

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),

  -- Identidad del vehículo (viene directo del Excel del SII)
  sii_code text not null,              -- "Código SII": identifica una versión/trim específico
  year int not null,                   -- "Año": año-modelo de esta fila
  vehicle_type text,                   -- "Tipo" (ej. Comercial) — categoría del SII

  brand text not null,                 -- "Marca"
  model text not null,                 -- "Modelo"
  version text,                        -- "Versión"

  -- Specs técnicas
  doors int,                           -- "Puertas"
  engine_cc int,                       -- "Cilindrada (CC)"
  horsepower int,                      -- "Potencia (HP)"
  fuel_type text,                      -- "Combustible"
  transmission text,                   -- "Transmisión"
  gears int,                           -- "Marchas"
  drivetrain text,                     -- "Tracción"
  country_origin text,                 -- "País"

  -- Equipamiento
  equipment_codes text,                -- "Equipamiento" tal cual viene del Excel (siglas sin decodificar)
  equipment jsonb,                     -- lista decodificada con la hoja "Equipamiento Detallado", ej. ["Aire Acondicionado", "ABS"]

  -- Valores fiscales — se sobrescriben cada año que reimportes el archivo nuevo del SII
  fiscal_valuation numeric,            -- "Tasación 2026"
  circulation_permit numeric,          -- "Permiso 2026"
  ev_benefit_law_21505 text,           -- "Beneficio Ley 21.505": descuento en el permiso para eléctricos/híbridos enchufables
  valuation_year int not null,         -- año de la publicación del SII de la que salió esta tasación (ej. 2026)

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Un vehículo (versión) no puede repetirse en el mismo año-modelo
  unique (sii_code, year)
);

create index if not exists idx_vehicles_brand_model on public.vehicles (brand, model);
create index if not exists idx_vehicles_sii_code on public.vehicles (sii_code);
create index if not exists idx_vehicles_year on public.vehicles (year);

-- Habilitar RLS en vehículos
alter table public.vehicles enable row level security;

-- Política de lectura pública para vehículos (usuarios anónimos y autenticados)
drop policy if exists "Lectura pública de vehículos" on public.vehicles;
create policy "Lectura pública de vehículos" on public.vehicles
  for select using (true);


-- Tabla de perfiles de usuario (conectada a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Habilitar RLS en profiles
alter table public.profiles enable row level security;

-- Políticas de RLS para profiles
create policy "Lectura pública de perfiles" on public.profiles
  for select using (true);

create policy "Los usuarios pueden actualizar su propio perfil" on public.profiles
  for update using (auth.uid() = id);

create policy "Los usuarios pueden insertar su propio perfil" on public.profiles
  for insert with check (auth.uid() = id);

-- Función y trigger automático para crear perfil al registrarse
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

-- Trigger cuando un usuario nuevo se crea en auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ==========================================
-- Tabla de Reseñas de Vehículos
-- ==========================================
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating int not null check (rating >= 1 and rating <= 5),
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_vehicle_id on public.reviews(vehicle_id);
create index if not exists idx_reviews_user_id on public.reviews(user_id);

alter table public.reviews enable row level security;

create policy "Lectura pública de reseñas" on public.reviews
  for select using (true);

create policy "Usuarios autenticados pueden crear reseñas" on public.reviews
  for insert with check (auth.uid() = user_id);

create policy "Usuarios pueden actualizar sus propias reseñas" on public.reviews
  for update using (auth.uid() = user_id);

create policy "Usuarios pueden eliminar sus propias reseñas" on public.reviews
  for delete using (auth.uid() = user_id);

-- ==========================================
-- Tabla de Resúmenes IA (Gemini)
-- ==========================================
create table if not exists public.ai_summaries (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null unique references public.vehicles(id) on delete cascade,
  pros jsonb default '[]'::jsonb,
  cons jsonb default '[]'::jsonb,
  verdict text,
  based_on_review_count int default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_summaries_vehicle_id on public.ai_summaries(vehicle_id);

alter table public.ai_summaries enable row level security;

create policy "Lectura pública de resúmenes IA" on public.ai_summaries
  for select using (true);

create policy "Usuarios autenticados pueden guardar resúmenes IA" on public.ai_summaries
  for all using (true);

