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
drop policy if exists "Lectura pública de vehículos" on public.vehicles;
create policy "Lectura pública de vehículos" on public.vehicles
  for select using (true);


-- Tabla de perfiles de usuario (conectada a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  bio text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Habilitar RLS en profiles
alter table public.profiles enable row level security;

-- Políticas de RLS para profiles
drop policy if exists "Lectura pública de perfiles" on public.profiles;
create policy "Lectura pública de perfiles" on public.profiles
  for select using (true);

drop policy if exists "Los usuarios pueden actualizar su propio perfil" on public.profiles;
create policy "Los usuarios pueden actualizar su propio perfil" on public.profiles
  for update using (auth.uid() = id);

drop policy if exists "Los usuarios pueden insertar su propio perfil" on public.profiles;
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
$$ language plpgsql security definer set search_path = public, pg_temp;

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
  likes_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_vehicle_id on public.reviews(vehicle_id);
create index if not exists idx_reviews_user_id on public.reviews(user_id);
create index if not exists idx_reviews_likes_count on public.reviews(likes_count desc);

alter table public.reviews enable row level security;

drop policy if exists "Lectura pública de reseñas" on public.reviews;
create policy "Lectura pública de reseñas" on public.reviews
  for select using (true);

drop policy if exists "Usuarios autenticados pueden crear reseñas" on public.reviews;
create policy "Usuarios autenticados pueden crear reseñas" on public.reviews
  for insert with check (auth.uid() = user_id);

drop policy if exists "Usuarios pueden actualizar sus propias reseñas" on public.reviews;
create policy "Usuarios pueden actualizar sus propias reseñas" on public.reviews
  for update using (auth.uid() = user_id);

drop policy if exists "Usuarios o administradores pueden eliminar reseñas" on public.reviews;
create policy "Usuarios o administradores pueden eliminar reseñas" on public.reviews
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    )
  );

-- ==========================================
-- Tabla de Likes de Reseñas
-- ==========================================
create table if not exists public.review_likes (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);

create index if not exists idx_review_likes_review_id on public.review_likes(review_id);
create index if not exists idx_review_likes_user_id on public.review_likes(user_id);

alter table public.review_likes enable row level security;

drop policy if exists "Lectura pública de likes" on public.review_likes;
create policy "Lectura pública de likes" on public.review_likes
  for select using (true);

drop policy if exists "Usuarios autenticados pueden dar like" on public.review_likes;
create policy "Usuarios autenticados pueden dar like" on public.review_likes
  for insert with check (auth.uid() = user_id);

drop policy if exists "Usuarios pueden quitar su propio me gusta" on public.review_likes;
create policy "Usuarios pueden quitar su propio me gusta" on public.review_likes
  for delete using (auth.uid() = user_id);

-- Trigger para mantener el contador de likes en public.reviews
create or replace function public.handle_review_like_change()
returns trigger as $$
begin
  if (TG_OP = 'INSERT') then
    update public.reviews
    set likes_count = likes_count + 1
    where id = NEW.review_id;
    return NEW;
  elsif (TG_OP = 'DELETE') then
    update public.reviews
    set likes_count = greatest(0, likes_count - 1)
    where id = OLD.review_id;
    return OLD;
  end if;
  return null;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists on_review_like_change on public.review_likes;
create trigger on_review_like_change
  after insert or delete on public.review_likes
  for each row execute function public.handle_review_like_change();

-- ==========================================
-- Tabla de Reportes de Reseñas
-- ==========================================
create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_review_reports_review_id on public.review_reports(review_id);
create index if not exists idx_review_reports_status on public.review_reports(status);

alter table public.review_reports enable row level security;

drop policy if exists "Usuarios autenticados pueden crear reportes" on public.review_reports;
create policy "Usuarios autenticados pueden crear reportes" on public.review_reports
  for insert with check (auth.uid() = user_id);

drop policy if exists "Administradores o reporteros pueden leer reportes" on public.review_reports;
create policy "Administradores o reporteros pueden leer reportes" on public.review_reports
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    )
  );

drop policy if exists "Administradores pueden actualizar reportes" on public.review_reports;
create policy "Administradores pueden actualizar reportes" on public.review_reports
  for update using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    )
  );

drop policy if exists "Administradores pueden eliminar reportes" on public.review_reports;
create policy "Administradores pueden eliminar reportes" on public.review_reports
  for delete using (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    )
  );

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

drop policy if exists "Lectura pública de resúmenes IA" on public.ai_summaries;
create policy "Lectura pública de resúmenes IA" on public.ai_summaries
  for select using (true);

-- Las escrituras de IA están reservadas al servicio del servidor.
