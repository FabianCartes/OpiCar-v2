-- =======================================================
-- MIGRACIÓN DE BASE DE DATOS PARA LIKES, REPORTES Y ADMIN
-- Ejecutar este script completo en el SQL Editor de Supabase
-- =======================================================

-- 1. Agregar columna likes_count a la tabla reviews existente
alter table public.reviews
add column if not exists likes_count int not null default 0;

-- 2. Agregar columna is_admin a la tabla profiles existente
alter table public.profiles
add column if not exists is_admin boolean not null default false;

-- 3. Crear tabla de me gustas (review_likes)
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
$$ language plpgsql security definer;

drop trigger if exists on_review_like_change on public.review_likes;
create trigger on_review_like_change
  after insert or delete on public.review_likes
  for each row execute function public.handle_review_like_change();

-- 4. Crear tabla de reportes de reseñas (review_reports)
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

-- 5. Permitir a administradores eliminar reseñas reportadas
drop policy if exists "Usuarios o administradores pueden eliminar reseñas" on public.reviews;
create policy "Usuarios o administradores pueden eliminar reseñas" on public.reviews
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and is_admin = true
    )
  );
