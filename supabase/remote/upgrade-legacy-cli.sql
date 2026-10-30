do $opicar_upgrade$ begin execute $opicar_statements$
-- Actualización específica del esquema legado de OpiCar; ensayar antes de aplicar.
-- Una transacción: no elimina vehículos, usuarios, reseñas, resúmenes ni fotografías.

set local statement_timeout='120s';
set local lock_timeout='10s';
do $$ begin
  if to_regclass('public.vehicle_models') is not null then raise exception 'El esquema ya fue actualizado; usar migraciones posteriores.'; end if;
  if (select count(*) from public.vehicles)<>82034 or (select count(*) from public.reviews)<>5
    or (select count(*) from public.profiles)<>2 then raise exception 'Los datos cambiaron desde el respaldo; repetir diagnóstico y backup.'; end if;
  if exists(select 1 from public.vehicle_packages) or exists(select 1 from public.package_likes) then
    raise exception 'Aparecieron paquetes desde el respaldo; revisar antes de migrar.'; end if;
end $$;
create temporary table opicar_before_data as select jsonb_build_object('vehicles',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","sii_code","year","vehicle_type","brand","model","version","doors","engine_cc","horsepower","fuel_type","transmission","gears","drivetrain","country_origin","equipment_codes","equipment","fiscal_valuation","circulation_permit","ev_benefit_law_21505","valuation_year","created_at","updated_at","image_url","image_credit" from public."vehicles") original),'profiles',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","display_name","avatar_url","bio","created_at","updated_at","is_admin" from public."profiles") original),'reviews',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","vehicle_id","user_id","rating","body","created_at","updated_at","likes_count" from public."reviews") original),'review_likes',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","review_id","user_id","created_at" from public."review_likes") original),'review_reports',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","review_id","user_id","reason","details","status","created_at","updated_at" from public."review_reports") original),'ai_summaries',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","vehicle_id","pros","cons","verdict","based_on_review_count","updated_at" from public."ai_summaries") original),'vehicle_packages',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","user_id","title","description","items","likes_count","is_public","created_at" from public."vehicle_packages") original),'image_review_queue',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","brand","model","candidates","status","approved_url","approved_credit","approved_license","created_at","reviewed_at" from public."image_review_queue") original)) as snapshot;
do $$ declare p record; begin
  for p in select schemaname,tablename,policyname from pg_policies
    where (schemaname='public' and tablename=any(array['vehicles','profiles','reviews','review_likes','review_reports','ai_summaries','vehicle_packages','package_likes','image_review_queue']))
      or (schemaname='storage' and tablename='objects' and
        (coalesce(qual,'')||coalesce(with_check,'')) like '%avatars%')
  loop execute format('drop policy %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;
revoke all on public."vehicles",public."profiles",public."reviews",public."review_likes",public."review_reports",public."ai_summaries",public."vehicle_packages",public."package_likes",public."image_review_queue" from public,anon,authenticated;
alter table public.vehicle_packages add column updated_at timestamptz not null default now();
alter table public.vehicle_packages alter column description set default '';
alter table public.vehicle_packages alter column description set not null;
alter table public.vehicle_packages alter column created_at set not null;
alter table public.vehicle_packages add constraint vehicle_packages_title_check check(length(trim(title)) between 1 and 120);
alter table public.vehicle_packages add constraint vehicle_packages_items_check check(jsonb_typeof(items)='array' and jsonb_array_length(items)>=2);
alter table public.vehicle_packages add constraint vehicle_packages_likes_count_check check(likes_count>=0);
alter table public.vehicle_packages drop constraint vehicle_packages_user_id_fkey;
alter table public.vehicle_packages add constraint vehicle_packages_user_id_fkey foreign key(user_id) references public.profiles(id) on delete cascade;
alter table public.package_likes add column id uuid not null default gen_random_uuid();
alter table public.package_likes drop constraint package_likes_pkey;
alter table public.package_likes add primary key(id);
alter table public.package_likes add unique(package_id,user_id);
alter table public.package_likes alter column created_at set not null;
alter table public.package_likes drop constraint package_likes_user_id_fkey;
alter table public.package_likes add constraint package_likes_user_id_fkey foreign key(user_id) references public.profiles(id) on delete cascade;
alter table public.image_review_queue add column approved_source_url text,add column approved_license_url text,add column image_changes text;
alter table public.image_review_queue alter column candidates set default '[]'::jsonb;
alter table public.image_review_queue add constraint image_review_queue_status_check check(status in ('pending','approved','rejected'));

-- 20261029000000_base.sql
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


-- 20261029000100_reliability.sql
-- Complete the catalog contract and protect all client-visible mutations.
-- Additive migration; existing duplicate reviews intentionally stop the migration.

revoke create on schema public from public, anon, authenticated;

create or replace function public.normalized(value text)
returns text language sql immutable parallel safe set search_path = pg_catalog as $$
  select translate(lower(regexp_replace(trim(coalesce(value,'')), '\s+', ' ', 'g')), 'áéíóúüñ', 'aeiouun')
$$;

create or replace function public.model_display(brand text, model text)
returns text language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when upper(trim(brand)) = 'PORSCHE' then
    case upper(trim(model))
      when 'GT3' then '911 GT3' when 'GT2' then '911 GT2'
      when '992' then '911 (992)' when 'CARRERA' then '911 Carrera'
      when 'TURBO' then '911 Turbo' when 'S/T' then '911 S/T'
      else replace(trim(model),'_',' ') end
    else replace(trim(model),'_',' ') end
$$;

create table if not exists public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  display_name text not null,
  unique (brand, model)
);
alter table public.vehicle_models enable row level security;
create policy models_read on public.vehicle_models for select to anon, authenticated using (true);

alter table public.vehicles
  add column if not exists model_id uuid references public.vehicle_models(id),
  add column if not exists image_url text,
  add column if not exists image_credit text,
  add column if not exists image_source_url text,
  add column if not exists image_license text,
  add column if not exists image_license_url text,
  add column if not exists image_changes text;

create or replace function public.assign_vehicle_model()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.vehicle_models(brand,model,display_name)
    values (upper(trim(new.brand)),upper(regexp_replace(replace(trim(new.model),'_',' '),'\s+',' ','g')),
      public.model_display(new.brand,new.model))
    on conflict (brand,model) do update set display_name=excluded.display_name
    returning id into new.model_id;
  new.updated_at=now();
  return new;
end $$;
create trigger assign_vehicle_model before insert or update of brand,model on public.vehicles
  for each row execute function public.assign_vehicle_model();

insert into public.vehicle_models(brand,model,display_name)
select distinct upper(trim(brand)),upper(regexp_replace(replace(trim(model),'_',' '),'\s+',' ','g')),
  public.model_display(upper(trim(brand)),upper(regexp_replace(replace(trim(model),'_',' '),'\s+',' ','g')))
from public.vehicles on conflict(brand,model) do nothing;
update public.vehicles v set model_id=m.id from public.vehicle_models m
where m.brand=upper(trim(v.brand)) and m.model=upper(regexp_replace(replace(trim(v.model),'_',' '),'\s+',' ','g'));
alter table public.vehicles alter column model_id set not null;
create index vehicles_model_year_idx on public.vehicles(model_id,year desc);
create index vehicles_brand_normalized_idx on public.vehicles(public.normalized(brand));

-- RLS controls rows; explicit column grants protect administrator flags/counters.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert(id,display_name,avatar_url,bio) on public.profiles to authenticated;
grant update(display_name,avatar_url,bio,updated_at) on public.profiles to authenticated;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce((select is_admin from public.profiles where id=auth.uid()),false)
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.reviews add column model_id uuid references public.vehicle_models(id);
update public.reviews r set model_id=v.model_id from public.vehicles v where v.id=r.vehicle_id;
alter table public.reviews alter column model_id set not null;
alter table public.reviews add constraint reviews_user_model_unique unique(user_id,model_id);
alter table public.reviews add constraint reviews_body_valid check(length(trim(body)) between 1 and 5000);
create index reviews_model_idx on public.reviews(model_id);
create or replace function public.assign_review_model()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  select model_id into strict new.model_id from public.vehicles where id=new.vehicle_id;
  new.updated_at=now();
  return new;
end $$;
create trigger assign_review_model before insert or update of vehicle_id on public.reviews
  for each row execute function public.assign_review_model();
revoke all on public.reviews from anon,authenticated;
grant select on public.reviews to anon,authenticated;
grant insert(vehicle_id,user_id,rating,body) on public.reviews to authenticated;
grant update(vehicle_id,rating,body,updated_at) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
revoke all on public.ai_summaries from anon,authenticated;
grant select on public.ai_summaries to anon,authenticated;
alter table public.ai_summaries add column if not exists reviews_fingerprint text;
alter table public.ai_summaries add column if not exists source text not null default 'gemini';
alter table public.review_reports add constraint reports_status_valid check(status in ('pending','dismissed','resolved'));
revoke all on public.review_reports from anon,authenticated;
grant select,delete on public.review_reports to authenticated;
grant insert(review_id,user_id,reason,details) on public.review_reports to authenticated;
grant update(status,updated_at) on public.review_reports to authenticated;

create or replace function public.invalidate_model_summaries()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    delete from public.ai_summaries a using public.vehicles v
      where a.vehicle_id=v.id and v.model_id=old.model_id;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    delete from public.ai_summaries a using public.vehicles v
      where a.vehicle_id=v.id and v.model_id=new.model_id;
  end if;
  return null;
end $$;
create trigger invalidate_model_summaries after insert or update or delete on public.reviews
  for each row execute function public.invalidate_model_summaries();

create table public.user_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  vehicle_brand text not null,
  vehicle_model text not null,
  created_at timestamptz not null default now(),
  unique(user_id,vehicle_brand,vehicle_model)
);
create index favorites_owner_idx on public.user_favorites(user_id);
create or replace function public.normalize_favorite()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  new.vehicle_brand=upper(trim(new.vehicle_brand));
  new.vehicle_model=upper(trim(new.vehicle_model));
  return new;
end $$;
create trigger normalize_favorite before insert or update on public.user_favorites
  for each row execute function public.normalize_favorite();
alter table public.user_favorites enable row level security;
create policy favorites_owner on public.user_favorites for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

create table if not exists public.vehicle_packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(length(trim(title)) between 1 and 120),
  description text not null default '',
  items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)>=2),
  is_public boolean not null default true,
  likes_count integer not null default 0 check(likes_count>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index packages_owner_idx on public.vehicle_packages(user_id);
alter table public.vehicle_packages enable row level security;
create policy packages_read on public.vehicle_packages for select to anon,authenticated
  using(is_public or user_id=auth.uid());
create policy packages_insert on public.vehicle_packages for insert to authenticated with check(user_id=auth.uid());
create policy packages_update on public.vehicle_packages for update to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy packages_delete on public.vehicle_packages for delete to authenticated using(user_id=auth.uid());
create or replace function public.check_package_limit()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform id from public.profiles where id=new.user_id for update;
  if (select count(*) from public.vehicle_packages where user_id=new.user_id)>=2 then
    raise exception 'Solamente pueden crearse 2 paquetes por persona.';
  end if;
  return new;
end $$;
create trigger check_package_limit before insert on public.vehicle_packages
  for each row execute function public.check_package_limit();
revoke all on public.vehicle_packages from anon,authenticated;
grant select on public.vehicle_packages to anon,authenticated;
grant insert(user_id,title,description,items,is_public) on public.vehicle_packages to authenticated;
grant update(title,description,items,is_public,updated_at) on public.vehicle_packages to authenticated;
grant delete on public.vehicle_packages to authenticated;

create table if not exists public.package_likes (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.vehicle_packages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(package_id,user_id)
);
create index package_likes_owner_idx on public.package_likes(user_id);
alter table public.package_likes enable row level security;
create policy package_likes_read on public.package_likes for select to authenticated using(user_id=auth.uid());
create or replace function public.handle_package_like_change()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then
    update public.vehicle_packages set likes_count=likes_count+1 where id=new.package_id;
    return new;
  end if;
  update public.vehicle_packages set likes_count=greatest(0,likes_count-1) where id=old.package_id;
  return old;
end $$;
create trigger package_like_counter after insert or delete on public.package_likes
  for each row execute function public.handle_package_like_change();

create or replace function public.toggle_package_like(target_package_id uuid)
returns table(liked boolean,likes_count integer) language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid();
begin
  if actor is null then raise insufficient_privilege using message='Inicia sesión para dar me gusta.'; end if;
  perform 1 from public.vehicle_packages p where p.id=target_package_id and (p.is_public or p.user_id=actor);
  if not found then raise insufficient_privilege using message='El paquete no está disponible.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_package_id::text||actor::text,0));
  if exists(select 1 from public.package_likes l where l.package_id=target_package_id and l.user_id=actor) then
    delete from public.package_likes l where l.package_id=target_package_id and l.user_id=actor;
    liked=false;
  else
    insert into public.package_likes(package_id,user_id) values(target_package_id,actor);
    liked=true;
  end if;
  select p.likes_count into likes_count from public.vehicle_packages p where p.id=target_package_id;
  return next;
end $$;
revoke all on function public.toggle_package_like(uuid) from public;
grant execute on function public.toggle_package_like(uuid) to authenticated;

create table if not exists public.image_review_queue (
  id uuid primary key default gen_random_uuid(),
  brand text not null, model text not null,
  candidates jsonb not null default '[]',
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  approved_url text, approved_credit text,
  approved_source_url text, approved_license text, approved_license_url text,
  image_changes text,
  created_at timestamptz not null default now(),
  unique(brand,model)
);
alter table public.image_review_queue enable row level security;
-- Administrative import tools use service_role only; no public grants.
revoke all on public.image_review_queue from anon,authenticated;
grant select on public.vehicle_models,public.vehicles to anon,authenticated;
grant select,insert,delete on public.user_favorites to authenticated;
grant select on public.package_likes to authenticated;
grant all on all tables in schema public to service_role;

create or replace function public.matches_terms(value text,terms jsonb,kind text)
returns boolean language plpgsql immutable parallel safe set search_path=public,pg_temp as $$
declare term text; content text=public.normalized(value); pattern text;
begin
  if terms is null or terms='[]'::jsonb then return true; end if;
  for term in select public.normalized(jsonb_array_elements_text(terms)) loop
    pattern=case
      when kind='fuel' and term='gasolina' then 'gasolina|bencina'
      when kind='fuel' and term='diesel' then 'diesel|gasoil|petroleo'
      when kind='fuel' and term='hibrido' then 'hibrid|hybrid|phev'
      when kind='fuel' and term='electrico' then 'electric'
      when kind='transmission' and term='manual' then 'manual|mecanica|(^| )mt($| )'
      when kind='transmission' and term='automatica' then 'autom|cvt|dct|dsg|tiptronic|steptronic|(^| )at($| )'
      when kind='drive' and term in ('awd','4wd','4x4') then 'awd|4wd|4x4|quattro|4matic|xdrive'
      when kind='drive' and term='fwd' then 'fwd|delantera'
      when kind='drive' and term='rwd' then 'rwd|trasera'
      when kind='type' and term='suv' then 'suv|todoterreno|todo terreno|jeep|crossover'
      when kind='type' and term='sedan' then 'sedan|automovil'
      when kind='type' and term='camioneta' then 'camioneta|pickup|pick-up|cabina'
      when kind='type' and term='descapotable' then 'descapotable|convertible|cabrio|roadster|spider|spyder'
      when kind='type' and term='moto' then 'moto|scooter'
      when kind='type' and term='coupe' then 'coupe'
      else null end;
    if pattern is null then
      if position(term in content)>0 then return true; end if;
    elsif content ~ pattern then return true;
    end if;
  end loop;
  return false;
end $$;

create or replace function public.get_grouped_vehicles(p_filters jsonb default '{}',p_page integer default 1,
  p_limit integer default 20,p_sort text default 'catalog')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.*,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>'search','')='' or position(public.normalized(p_filters->>'search') in
    public.normalized(v.brand||' '||m.display_name||' '||v.model||' '||coalesce(v.version,'')))>0)
  and (coalesce(p_filters->'brands','[]')='[]'::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->'brands') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>'model','')='' or public.normalized(m.model)=public.normalized(p_filters->>'model')
    or public.normalized(m.display_name)=public.normalized(p_filters->>'model'))
  and (p_filters->>'year' is null or v.year=(p_filters->>'year')::integer)
  and (p_filters->>'minCc' is null or v.engine_cc>=(p_filters->>'minCc')::integer)
  and (p_filters->>'maxCc' is null or v.engine_cc<=(p_filters->>'maxCc')::integer)
  and (p_filters->>'minPermit' is null or v.circulation_permit>=(p_filters->>'minPermit')::numeric)
  and (p_filters->>'maxPermit' is null or v.circulation_permit<=(p_filters->>'maxPermit')::numeric)
  and public.matches_terms(v.fuel_type,p_filters->'fuelTypes','fuel')
  and public.matches_terms(v.transmission,p_filters->'transmissions','transmission')
  and public.matches_terms(coalesce(v.drivetrain,'')||' '||coalesce(v.version,''),p_filters->'drivetrains','drive')
  and public.matches_terms(coalesce(v.vehicle_type,'')||' '||coalesce(v.version,'')||' '||v.model,p_filters->'vehicleTypes','type')
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(to_jsonb(f)-'display_name' order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort='rating' then rating end desc nulls last,
    case when p_sort='rating' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  'groupedModels',coalesce((select jsonb_agg(jsonb_build_object(
    'id',representative->>'id','modelId',model_id,'brand',brand,'model',model,
    'minYear',min_year,'maxYear',max_year,'totalVariants',variants,'representativeVehicle',representative,
    'averageRating',rating,'reviewCount',review_count)) from page),'[]'::jsonb),
  'totalModels',(select count(*) from all_models),
  'hasMore',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;

create or replace function public.get_model_variants(p_model_id uuid default null,p_brand text default null,p_model text default null)
returns setof public.vehicles language sql stable security invoker set search_path=public,pg_temp as $$
  select v.* from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (p_model_id is not null and v.model_id=p_model_id) or
    (p_model_id is null and public.normalized(m.brand)=public.normalized(p_brand)
      and (public.normalized(m.model)=public.normalized(replace(p_model,'_',' ')) or public.normalized(m.display_name)=public.normalized(p_model)))
  order by v.year desc,v.id
$$;
create or replace function public.get_vehicle_brands()
returns table(brand text,variants bigint) language sql stable security invoker set search_path=public,pg_temp as $$
  select brand,count(*) from public.vehicles group by brand order by count(*) desc,brand
$$;
grant execute on function public.get_grouped_vehicles(jsonb,integer,integer,text),
  public.get_model_variants(uuid,text,text),public.get_vehicle_brands() to anon,authenticated;

-- Functions not explicitly exposed must not acquire public invocation by default.
revoke all on function public.assign_vehicle_model(),public.assign_review_model(),
  public.invalidate_model_summaries(),public.handle_package_like_change(),public.check_package_limit(),
  public.handle_new_user(),public.handle_review_like_change(),public.normalize_favorite() from public;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy avatars_read on storage.objects for select to anon,authenticated using(bucket_id='avatars');
create policy avatars_insert on storage.objects for insert to authenticated
  with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
  with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);


-- 20261029000200_favorites_and_metadata.sql

create or replace function public.toggle_favorite(p_brand text,p_model text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid(); b text=upper(trim(p_brand)); m text=upper(trim(p_model));
begin
  if actor is null then raise insufficient_privilege using message='Inicia sesión para guardar favoritos.'; end if;
  if coalesce(b,'')='' or coalesce(m,'')='' then raise exception 'El vehículo no es válido.'; end if;
  if not exists(select 1 from public.vehicle_models vm where public.normalized(vm.brand)=public.normalized(b)
    and (public.normalized(vm.model)=public.normalized(m) or public.normalized(vm.display_name)=public.normalized(m))) then
    raise exception 'El modelo ya no está disponible en el catálogo.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||b||'::'||m,0));
  if exists(select 1 from public.user_favorites f where f.user_id=actor and f.vehicle_brand=b and f.vehicle_model=m) then
    delete from public.user_favorites f where f.user_id=actor and f.vehicle_brand=b and f.vehicle_model=m;
    return false;
  end if;
  insert into public.user_favorites(user_id,vehicle_brand,vehicle_model) values(actor,b,m);
  return true;
end $$;
revoke all on function public.toggle_favorite(text,text) from public;
grant execute on function public.toggle_favorite(text,text) to authenticated;

create or replace function public.json_string_array(value jsonb)
returns boolean language sql immutable parallel safe set search_path=pg_catalog as $$
  select case when jsonb_typeof(value)='array' then not exists(
    select 1 from jsonb_array_elements(value) element where jsonb_typeof(element)<>'string') else false end
$$;
alter table public.ai_summaries add constraint ai_summary_arrays_valid
  check(public.json_string_array(pros) and public.json_string_array(cons));

-- Complete attribution without downloading every vehicle variant.
create or replace function public.get_photo_credits()
returns table(id uuid,brand text,model text,image_url text,image_credit text,image_source_url text,
  image_license text,image_license_url text,image_changes text)
language sql stable security invoker set search_path=public,pg_temp as $$
  select distinct on (v.model_id,v.image_url) v.id,v.brand,v.model,v.image_url,v.image_credit,
    v.image_source_url,v.image_license,v.image_license_url,v.image_changes
  from public.vehicles v where v.image_url is not null order by v.model_id,v.image_url,v.id
$$;
grant execute on function public.get_photo_credits() to anon,authenticated;


-- 20261029000300_review_likes.sql

create or replace function public.toggle_review_like(p_review_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Inicia sesión para continuar.'; end if;
  if not exists(select 1 from public.reviews where id=p_review_id) then raise exception 'La reseña ya no está disponible.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || p_review_id::text,0));
  delete from public.review_likes where user_id=actor and review_id=p_review_id;
  if found then return false; end if;
  insert into public.review_likes(user_id,review_id) values(actor,p_review_id);
  return true;
end $$;
revoke all on function public.toggle_review_like(uuid) from public;
grant execute on function public.toggle_review_like(uuid) to authenticated;
-- El cliente sólo modifica likes mediante la operación atómica.
revoke insert,update,delete on public.review_likes from anon,authenticated;


-- 20261029000400_ai_budget.sql

create table public.ai_generation_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  requests int not null default 0,
  primary key(user_id,day)
);
alter table public.ai_generation_usage enable row level security;
revoke all on public.ai_generation_usage from anon,authenticated;
grant all on public.ai_generation_usage to service_role;
create function public.consume_ai_budget(p_user_id uuid)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('opicar-ai-budget-'||current_date::text,0));
  if coalesce((select sum(requests) from public.ai_generation_usage where day=current_date),0)>=50 then return false; end if;
  if coalesce((select requests from public.ai_generation_usage where day=current_date and user_id=p_user_id),0)>=5 then return false; end if;
  insert into public.ai_generation_usage(user_id,day,requests) values(p_user_id,current_date,1)
    on conflict(user_id,day) do update set requests=ai_generation_usage.requests+1;
  return true;
end $$;
revoke all on function public.consume_ai_budget(uuid) from public,anon,authenticated;
grant execute on function public.consume_ai_budget(uuid) to service_role;


-- 20261029000500_catalog_performance.sql
-- Sólo convertir a JSON las fichas de la página, no las 81.611 variantes del catálogo.
create or replace function public.get_grouped_vehicles(p_filters jsonb default '{}',p_page integer default 1,
  p_limit integer default 20,p_sort text default 'catalog')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>'search','')='' or position(public.normalized(p_filters->>'search') in
    public.normalized(v.brand||' '||m.display_name||' '||v.model||' '||coalesce(v.version,'')))>0)
  and (coalesce(p_filters->'brands','[]')='[]'::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->'brands') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>'model','')='' or public.normalized(m.model)=public.normalized(p_filters->>'model')
    or public.normalized(m.display_name)=public.normalized(p_filters->>'model'))
  and (p_filters->>'year' is null or v.year=(p_filters->>'year')::integer)
  and (p_filters->>'minCc' is null or v.engine_cc>=(p_filters->>'minCc')::integer)
  and (p_filters->>'maxCc' is null or v.engine_cc<=(p_filters->>'maxCc')::integer)
  and (p_filters->>'minPermit' is null or v.circulation_permit>=(p_filters->>'minPermit')::numeric)
  and (p_filters->>'maxPermit' is null or v.circulation_permit<=(p_filters->>'maxPermit')::numeric)
  and public.matches_terms(v.fuel_type,p_filters->'fuelTypes','fuel')
  and public.matches_terms(v.transmission,p_filters->'transmissions','transmission')
  and public.matches_terms(coalesce(v.drivetrain,'')||' '||coalesce(v.version,''),p_filters->'drivetrains','drive')
  and public.matches_terms(coalesce(v.vehicle_type,'')||' '||coalesce(v.version,'')||' '||v.model,p_filters->'vehicleTypes','type')
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort='rating' then rating end desc nulls last,
    case when p_sort='rating' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  'groupedModels',coalesce((select jsonb_agg(jsonb_build_object(
    'id',representative,'modelId',model_id,'brand',brand,'model',model,
    'minYear',min_year,'maxYear',max_year,'totalVariants',variants,'representativeVehicle',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    'averageRating',rating,'reviewCount',review_count)) from page),'[]'::jsonb),
  'totalModels',(select count(*) from all_models),
  'hasMore',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;


-- 20261029000600_skip_unused_filters.sql
-- Sólo convertir a JSON las fichas de la página, no las 81.611 variantes del catálogo.
create or replace function public.get_grouped_vehicles(p_filters jsonb default '{}',p_page integer default 1,
  p_limit integer default 20,p_sort text default 'catalog')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>'search','')='' or position(public.normalized(p_filters->>'search') in
    public.normalized(v.brand||' '||m.display_name||' '||v.model||' '||coalesce(v.version,'')))>0)
  and (coalesce(p_filters->'brands','[]')='[]'::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->'brands') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>'model','')='' or public.normalized(m.model)=public.normalized(p_filters->>'model')
    or public.normalized(m.display_name)=public.normalized(p_filters->>'model'))
  and (p_filters->>'year' is null or v.year=(p_filters->>'year')::integer)
  and (p_filters->>'minCc' is null or v.engine_cc>=(p_filters->>'minCc')::integer)
  and (p_filters->>'maxCc' is null or v.engine_cc<=(p_filters->>'maxCc')::integer)
  and (p_filters->>'minPermit' is null or v.circulation_permit>=(p_filters->>'minPermit')::numeric)
  and (p_filters->>'maxPermit' is null or v.circulation_permit<=(p_filters->>'maxPermit')::numeric)
  and (coalesce(p_filters->'fuelTypes','[]')='[]'::jsonb or public.matches_terms(v.fuel_type,p_filters->'fuelTypes','fuel'))
  and (coalesce(p_filters->'transmissions','[]')='[]'::jsonb or public.matches_terms(v.transmission,p_filters->'transmissions','transmission'))
  and (coalesce(p_filters->'drivetrains','[]')='[]'::jsonb or public.matches_terms(coalesce(v.drivetrain,'')||' '||coalesce(v.version,''),p_filters->'drivetrains','drive'))
  and (coalesce(p_filters->'vehicleTypes','[]')='[]'::jsonb or public.matches_terms(coalesce(v.vehicle_type,'')||' '||coalesce(v.version,'')||' '||v.model,p_filters->'vehicleTypes','type'))
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort='rating' then rating end desc nulls last,
    case when p_sort='rating' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  'groupedModels',coalesce((select jsonb_agg(jsonb_build_object(
    'id',representative,'modelId',model_id,'brand',brand,'model',model,
    'minYear',min_year,'maxYear',max_year,'totalVariants',variants,'representativeVehicle',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    'averageRating',rating,'reviewCount',review_count)) from page),'[]'::jsonb),
  'totalModels',(select count(*) from all_models),
  'hasMore',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;


-- 20261029000700_precompute_filter_text.sql

alter table public.vehicles
  add column normalized_fuel text generated always as (public.normalized(fuel_type)) stored,
  add column normalized_transmission text generated always as (public.normalized(transmission)) stored,
  add column normalized_drive text generated always as (public.normalized(coalesce(drivetrain,'')||' '||coalesce(version,''))) stored,
  add column normalized_type text generated always as (public.normalized(coalesce(vehicle_type,'')||' '||coalesce(version,'')||' '||model)) stored;

create function public.filter_pattern(terms jsonb,kind text)
returns text language plpgsql immutable parallel safe set search_path=public,pg_temp as $$
declare term text; pattern text; combined text=''; i integer; ch text;
begin
  if terms is null or terms='[]'::jsonb then return null; end if;
  for term in select public.normalized(jsonb_array_elements_text(terms)) loop
    pattern=case
      when kind='fuel' and term='gasolina' then 'gasolina|bencina'
      when kind='fuel' and term='diesel' then 'diesel|gasoil|petroleo'
      when kind='fuel' and term='hibrido' then 'hibrid|hybrid|phev'
      when kind='fuel' and term='electrico' then 'electric'
      when kind='transmission' and term='manual' then 'manual|mecanica|(^| )mt($| )'
      when kind='transmission' and term='automatica' then 'autom|cvt|dct|dsg|tiptronic|steptronic|(^| )at($| )'
      when kind='drive' and term in ('awd','4wd','4x4') then 'awd|4wd|4x4|quattro|4matic|xdrive'
      when kind='drive' and term='fwd' then 'fwd|delantera'
      when kind='drive' and term='rwd' then 'rwd|trasera'
      when kind='type' and term='suv' then 'suv|todoterreno|todo terreno|jeep|crossover'
      when kind='type' and term='sedan' then 'sedan|automovil'
      when kind='type' and term='camioneta' then 'camioneta|pickup|pick-up|cabina'
      when kind='type' and term='descapotable' then 'descapotable|convertible|cabrio|roadster|spider|spyder'
      when kind='type' and term='moto' then 'moto|scooter'
      when kind='type' and term='coupe' then 'coupe'
      else null end;

    if pattern is null then
      pattern='';
      for i in 1..length(term) loop
        ch=substr(term,i,1);
        if position(ch in (chr(92)||'.^$|?*+()[]{}'))>0 then pattern=pattern||chr(92); end if;
        pattern=pattern||ch;
      end loop;
    end if;
    combined=combined||case when combined='' then '' else '|' end||'('||pattern||')';
  end loop;
  return nullif(combined,'');
end $$;
grant execute on function public.filter_pattern(jsonb,text) to anon,authenticated;

create or replace function public.get_grouped_vehicles(p_filters jsonb default '{}',p_page integer default 1,
  p_limit integer default 20,p_sort text default 'catalog')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with options as materialized (
  select public.filter_pattern(p_filters->'fuelTypes','fuel') fuel,
    public.filter_pattern(p_filters->'transmissions','transmission') transmission,
    public.filter_pattern(p_filters->'drivetrains','drive') drive,
    public.filter_pattern(p_filters->'vehicleTypes','type') type
), filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id cross join options opt
  where (coalesce(p_filters->>'search','')='' or position(public.normalized(p_filters->>'search') in
    public.normalized(v.brand||' '||m.display_name||' '||v.model||' '||coalesce(v.version,'')))>0)
  and (coalesce(p_filters->'brands','[]')='[]'::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->'brands') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>'model','')='' or public.normalized(m.model)=public.normalized(p_filters->>'model')
    or public.normalized(m.display_name)=public.normalized(p_filters->>'model'))
  and (p_filters->>'year' is null or v.year=(p_filters->>'year')::integer)
  and (p_filters->>'minCc' is null or v.engine_cc>=(p_filters->>'minCc')::integer)
  and (p_filters->>'maxCc' is null or v.engine_cc<=(p_filters->>'maxCc')::integer)
  and (p_filters->>'minPermit' is null or v.circulation_permit>=(p_filters->>'minPermit')::numeric)
  and (p_filters->>'maxPermit' is null or v.circulation_permit<=(p_filters->>'maxPermit')::numeric)
  and (opt.fuel is null or v.normalized_fuel ~ opt.fuel)
  and (opt.transmission is null or v.normalized_transmission ~ opt.transmission)
  and (opt.drive is null or v.normalized_drive ~ opt.drive)
  and (opt.type is null or v.normalized_type ~ opt.type)
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
  where p_sort <> 'rating' or coalesce(s.review_count,0)>0
), page as (
  select * from all_models order by
    case when p_sort='rating' then rating end desc nulls last,
    case when p_sort='rating' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  'groupedModels',coalesce((select jsonb_agg(jsonb_build_object(
    'id',representative,'modelId',model_id,'brand',brand,'model',model,
    'minYear',min_year,'maxYear',max_year,'totalVariants',variants,'representativeVehicle',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    'averageRating',rating,'reviewCount',review_count)) from page),'[]'::jsonb),
  'totalModels',(select count(*) from all_models),
  'hasMore',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;


-- 20261029000800_precompute_search.sql

alter table public.vehicles
  add column normalized_brand text generated always as (public.normalized(brand)) stored,
  add column normalized_search text generated always as (public.normalized(brand||' '||public.model_display(brand,model)||' '||model||' '||coalesce(version,''))) stored;
create index vehicles_normalized_brand_idx on public.vehicles(normalized_brand);
create or replace function public.get_grouped_vehicles(p_filters jsonb default '{}',p_page integer default 1,
  p_limit integer default 20,p_sort text default 'catalog')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with options as materialized (
  select public.normalized(p_filters->>'search') search,
    public.normalized(p_filters->>'model') model,
    array(select public.normalized(jsonb_array_elements_text(coalesce(p_filters->'brands','[]')))) brands,
    public.filter_pattern(p_filters->'fuelTypes','fuel') fuel,
    public.filter_pattern(p_filters->'transmissions','transmission') transmission,
    public.filter_pattern(p_filters->'drivetrains','drive') drive,
    public.filter_pattern(p_filters->'vehicleTypes','type') type
), filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id cross join options opt
  where (opt.search='' or position(opt.search in v.normalized_search)>0)
  and (cardinality(opt.brands)=0 or v.normalized_brand=any(opt.brands))
  and (opt.model='' or public.normalized(m.model)=opt.model or public.normalized(m.display_name)=opt.model)
  and (p_filters->>'year' is null or v.year=(p_filters->>'year')::integer)
  and (p_filters->>'minCc' is null or v.engine_cc>=(p_filters->>'minCc')::integer)
  and (p_filters->>'maxCc' is null or v.engine_cc<=(p_filters->>'maxCc')::integer)
  and (p_filters->>'minPermit' is null or v.circulation_permit>=(p_filters->>'minPermit')::numeric)
  and (p_filters->>'maxPermit' is null or v.circulation_permit<=(p_filters->>'maxPermit')::numeric)
  and (opt.fuel is null or v.normalized_fuel ~ opt.fuel)
  and (opt.transmission is null or v.normalized_transmission ~ opt.transmission)
  and (opt.drive is null or v.normalized_drive ~ opt.drive)
  and (opt.type is null or v.normalized_type ~ opt.type)
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
  where p_sort <> 'rating' or coalesce(s.review_count,0)>0
), page as (
  select * from all_models order by
    case when p_sort='rating' then rating end desc nulls last,
    case when p_sort='rating' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  'groupedModels',coalesce((select jsonb_agg(jsonb_build_object(
    'id',representative,'modelId',model_id,'brand',brand,'model',model,
    'minYear',min_year,'maxYear',max_year,'totalVariants',variants,'representativeVehicle',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    'averageRating',rating,'reviewCount',review_count)) from page),'[]'::jsonb),
  'totalModels',(select count(*) from all_models),
  'hasMore',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;


-- 20261029000900_catalog_consistency.sql

-- Las correcciones editoriales de una variante deben conservar sus reseñas.
-- Una fusión que infrinja la reseña única falla y conserva ambas opiniones.
create or replace function public.sync_variant_review_model()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.reviews set model_id=new.model_id,updated_at=now() where vehicle_id=new.id;
  return new;
end $$;
-- model_id puede cambiar dentro del BEFORE trigger que normaliza marca/modelo.
drop trigger if exists sync_variant_review_model on public.vehicles;
create trigger sync_variant_review_model after update on public.vehicles
  for each row when(old.model_id is distinct from new.model_id)
  execute function public.sync_variant_review_model();
revoke all on function public.sync_variant_review_model() from public,anon,authenticated;

-- No depender de permisos implícitos del instalador para el catálogo y likes.
revoke all on public.vehicles,public.vehicle_models,public.review_likes from anon,authenticated;
grant select on public.vehicles,public.vehicle_models,public.review_likes to anon,authenticated;
revoke insert(is_admin),update(is_admin) on public.profiles from anon,authenticated;
revoke insert(likes_count),update(likes_count) on public.reviews,public.vehicle_packages from anon,authenticated;
alter table public.image_review_queue add column if not exists reviewed_at timestamptz;


update storage.buckets set file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='avatars';
create temporary table opicar_after_data as select jsonb_build_object('vehicles',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","sii_code","year","vehicle_type","brand","model","version","doors","engine_cc","horsepower","fuel_type","transmission","gears","drivetrain","country_origin","equipment_codes","equipment","fiscal_valuation","circulation_permit","ev_benefit_law_21505","valuation_year","created_at","updated_at","image_url","image_credit" from public."vehicles") original),'profiles',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","display_name","avatar_url","bio","created_at","updated_at","is_admin" from public."profiles") original),'reviews',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","vehicle_id","user_id","rating","body","created_at","updated_at","likes_count" from public."reviews") original),'review_likes',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","review_id","user_id","created_at" from public."review_likes") original),'review_reports',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","review_id","user_id","reason","details","status","created_at","updated_at" from public."review_reports") original),'ai_summaries',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","vehicle_id","pros","cons","verdict","based_on_review_count","updated_at" from public."ai_summaries") original),'vehicle_packages',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","user_id","title","description","items","likes_count","is_public","created_at" from public."vehicle_packages") original),'image_review_queue',(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "id","brand","model","candidates","status","approved_url","approved_credit","approved_license","created_at","reviewed_at" from public."image_review_queue") original)) as snapshot;
do $$ begin
  if (select snapshot from opicar_before_data) is distinct from (select snapshot from opicar_after_data) then
    raise exception 'La comprobación de conservación de datos falló. Se revierte la migración.';
  end if;
end $$;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations(version text primary key,statements text[],name text);
revoke all on schema supabase_migrations from public,anon,authenticated;
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000000',array['-- Tabla de catálogo de vehículos, poblada desde la Tasación Fiscal de Vehículos del SII.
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
    coalesce(new.raw_user_meta_data->>''display_name'', split_part(new.email, ''@'', 1)),
    new.raw_user_meta_data->>''avatar_url''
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
  if (TG_OP = ''INSERT'') then
    update public.reviews
    set likes_count = likes_count + 1
    where id = NEW.review_id;
    return NEW;
  elsif (TG_OP = ''DELETE'') then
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
  status text not null default ''pending'',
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
  pros jsonb default ''[]''::jsonb,
  cons jsonb default ''[]''::jsonb,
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
'],'base');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000100',array['-- Complete the catalog contract and protect all client-visible mutations.
-- Additive migration; existing duplicate reviews intentionally stop the migration.

revoke create on schema public from public, anon, authenticated;

create or replace function public.normalized(value text)
returns text language sql immutable parallel safe set search_path = pg_catalog as $$
  select translate(lower(regexp_replace(trim(coalesce(value,'''')), ''\s+'', '' '', ''g'')), ''áéíóúüñ'', ''aeiouun'')
$$;

create or replace function public.model_display(brand text, model text)
returns text language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when upper(trim(brand)) = ''PORSCHE'' then
    case upper(trim(model))
      when ''GT3'' then ''911 GT3'' when ''GT2'' then ''911 GT2''
      when ''992'' then ''911 (992)'' when ''CARRERA'' then ''911 Carrera''
      when ''TURBO'' then ''911 Turbo'' when ''S/T'' then ''911 S/T''
      else replace(trim(model),''_'','' '') end
    else replace(trim(model),''_'','' '') end
$$;

create table if not exists public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  display_name text not null,
  unique (brand, model)
);
alter table public.vehicle_models enable row level security;
create policy models_read on public.vehicle_models for select to anon, authenticated using (true);

alter table public.vehicles
  add column if not exists model_id uuid references public.vehicle_models(id),
  add column if not exists image_url text,
  add column if not exists image_credit text,
  add column if not exists image_source_url text,
  add column if not exists image_license text,
  add column if not exists image_license_url text,
  add column if not exists image_changes text;

create or replace function public.assign_vehicle_model()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.vehicle_models(brand,model,display_name)
    values (upper(trim(new.brand)),upper(regexp_replace(replace(trim(new.model),''_'','' ''),''\s+'','' '',''g'')),
      public.model_display(new.brand,new.model))
    on conflict (brand,model) do update set display_name=excluded.display_name
    returning id into new.model_id;
  new.updated_at=now();
  return new;
end $$;
create trigger assign_vehicle_model before insert or update of brand,model on public.vehicles
  for each row execute function public.assign_vehicle_model();

insert into public.vehicle_models(brand,model,display_name)
select distinct upper(trim(brand)),upper(regexp_replace(replace(trim(model),''_'','' ''),''\s+'','' '',''g'')),
  public.model_display(upper(trim(brand)),upper(regexp_replace(replace(trim(model),''_'','' ''),''\s+'','' '',''g'')))
from public.vehicles on conflict(brand,model) do nothing;
update public.vehicles v set model_id=m.id from public.vehicle_models m
where m.brand=upper(trim(v.brand)) and m.model=upper(regexp_replace(replace(trim(v.model),''_'','' ''),''\s+'','' '',''g''));
alter table public.vehicles alter column model_id set not null;
create index vehicles_model_year_idx on public.vehicles(model_id,year desc);
create index vehicles_brand_normalized_idx on public.vehicles(public.normalized(brand));

-- RLS controls rows; explicit column grants protect administrator flags/counters.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert(id,display_name,avatar_url,bio) on public.profiles to authenticated;
grant update(display_name,avatar_url,bio,updated_at) on public.profiles to authenticated;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce((select is_admin from public.profiles where id=auth.uid()),false)
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.reviews add column model_id uuid references public.vehicle_models(id);
update public.reviews r set model_id=v.model_id from public.vehicles v where v.id=r.vehicle_id;
alter table public.reviews alter column model_id set not null;
alter table public.reviews add constraint reviews_user_model_unique unique(user_id,model_id);
alter table public.reviews add constraint reviews_body_valid check(length(trim(body)) between 1 and 5000);
create index reviews_model_idx on public.reviews(model_id);
create or replace function public.assign_review_model()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  select model_id into strict new.model_id from public.vehicles where id=new.vehicle_id;
  new.updated_at=now();
  return new;
end $$;
create trigger assign_review_model before insert or update of vehicle_id on public.reviews
  for each row execute function public.assign_review_model();
revoke all on public.reviews from anon,authenticated;
grant select on public.reviews to anon,authenticated;
grant insert(vehicle_id,user_id,rating,body) on public.reviews to authenticated;
grant update(vehicle_id,rating,body,updated_at) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
revoke all on public.ai_summaries from anon,authenticated;
grant select on public.ai_summaries to anon,authenticated;
alter table public.ai_summaries add column if not exists reviews_fingerprint text;
alter table public.ai_summaries add column if not exists source text not null default ''gemini'';
alter table public.review_reports add constraint reports_status_valid check(status in (''pending'',''dismissed'',''resolved''));
revoke all on public.review_reports from anon,authenticated;
grant select,delete on public.review_reports to authenticated;
grant insert(review_id,user_id,reason,details) on public.review_reports to authenticated;
grant update(status,updated_at) on public.review_reports to authenticated;

create or replace function public.invalidate_model_summaries()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op in (''UPDATE'',''DELETE'') then
    delete from public.ai_summaries a using public.vehicles v
      where a.vehicle_id=v.id and v.model_id=old.model_id;
  end if;
  if tg_op in (''INSERT'',''UPDATE'') then
    delete from public.ai_summaries a using public.vehicles v
      where a.vehicle_id=v.id and v.model_id=new.model_id;
  end if;
  return null;
end $$;
create trigger invalidate_model_summaries after insert or update or delete on public.reviews
  for each row execute function public.invalidate_model_summaries();

create table public.user_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  vehicle_brand text not null,
  vehicle_model text not null,
  created_at timestamptz not null default now(),
  unique(user_id,vehicle_brand,vehicle_model)
);
create index favorites_owner_idx on public.user_favorites(user_id);
create or replace function public.normalize_favorite()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  new.vehicle_brand=upper(trim(new.vehicle_brand));
  new.vehicle_model=upper(trim(new.vehicle_model));
  return new;
end $$;
create trigger normalize_favorite before insert or update on public.user_favorites
  for each row execute function public.normalize_favorite();
alter table public.user_favorites enable row level security;
create policy favorites_owner on public.user_favorites for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

create table public.vehicle_packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(length(trim(title)) between 1 and 120),
  description text not null default '''',
  items jsonb not null check(jsonb_typeof(items)=''array'' and jsonb_array_length(items)>=2),
  is_public boolean not null default true,
  likes_count integer not null default 0 check(likes_count>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index packages_owner_idx on public.vehicle_packages(user_id);
alter table public.vehicle_packages enable row level security;
create policy packages_read on public.vehicle_packages for select to anon,authenticated
  using(is_public or user_id=auth.uid());
create policy packages_insert on public.vehicle_packages for insert to authenticated with check(user_id=auth.uid());
create policy packages_update on public.vehicle_packages for update to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy packages_delete on public.vehicle_packages for delete to authenticated using(user_id=auth.uid());
create or replace function public.check_package_limit()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform id from public.profiles where id=new.user_id for update;
  if (select count(*) from public.vehicle_packages where user_id=new.user_id)>=2 then
    raise exception ''Solamente pueden crearse 2 paquetes por persona.'';
  end if;
  return new;
end $$;
create trigger check_package_limit before insert on public.vehicle_packages
  for each row execute function public.check_package_limit();
revoke all on public.vehicle_packages from anon,authenticated;
grant select on public.vehicle_packages to anon,authenticated;
grant insert(user_id,title,description,items,is_public) on public.vehicle_packages to authenticated;
grant update(title,description,items,is_public,updated_at) on public.vehicle_packages to authenticated;
grant delete on public.vehicle_packages to authenticated;

create table public.package_likes (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.vehicle_packages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(package_id,user_id)
);
create index package_likes_owner_idx on public.package_likes(user_id);
alter table public.package_likes enable row level security;
create policy package_likes_read on public.package_likes for select to authenticated using(user_id=auth.uid());
create or replace function public.handle_package_like_change()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op=''INSERT'' then
    update public.vehicle_packages set likes_count=likes_count+1 where id=new.package_id;
    return new;
  end if;
  update public.vehicle_packages set likes_count=greatest(0,likes_count-1) where id=old.package_id;
  return old;
end $$;
create trigger package_like_counter after insert or delete on public.package_likes
  for each row execute function public.handle_package_like_change();

create or replace function public.toggle_package_like(target_package_id uuid)
returns table(liked boolean,likes_count integer) language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid();
begin
  if actor is null then raise insufficient_privilege using message=''Inicia sesión para dar me gusta.''; end if;
  perform 1 from public.vehicle_packages p where p.id=target_package_id and (p.is_public or p.user_id=actor);
  if not found then raise insufficient_privilege using message=''El paquete no está disponible.''; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_package_id::text||actor::text,0));
  if exists(select 1 from public.package_likes l where l.package_id=target_package_id and l.user_id=actor) then
    delete from public.package_likes l where l.package_id=target_package_id and l.user_id=actor;
    liked=false;
  else
    insert into public.package_likes(package_id,user_id) values(target_package_id,actor);
    liked=true;
  end if;
  select p.likes_count into likes_count from public.vehicle_packages p where p.id=target_package_id;
  return next;
end $$;
revoke all on function public.toggle_package_like(uuid) from public;
grant execute on function public.toggle_package_like(uuid) to authenticated;

create table public.image_review_queue (
  id uuid primary key default gen_random_uuid(),
  brand text not null, model text not null,
  candidates jsonb not null default ''[]'',
  status text not null default ''pending'' check(status in (''pending'',''approved'',''rejected'')),
  approved_url text, approved_credit text,
  approved_source_url text, approved_license text, approved_license_url text,
  image_changes text,
  created_at timestamptz not null default now(),
  unique(brand,model)
);
alter table public.image_review_queue enable row level security;
-- Administrative import tools use service_role only; no public grants.
revoke all on public.image_review_queue from anon,authenticated;
grant select on public.vehicle_models,public.vehicles to anon,authenticated;
grant select,insert,delete on public.user_favorites to authenticated;
grant select on public.package_likes to authenticated;
grant all on all tables in schema public to service_role;

create or replace function public.matches_terms(value text,terms jsonb,kind text)
returns boolean language plpgsql immutable parallel safe set search_path=public,pg_temp as $$
declare term text; content text=public.normalized(value); pattern text;
begin
  if terms is null or terms=''[]''::jsonb then return true; end if;
  for term in select public.normalized(jsonb_array_elements_text(terms)) loop
    pattern=case
      when kind=''fuel'' and term=''gasolina'' then ''gasolina|bencina''
      when kind=''fuel'' and term=''diesel'' then ''diesel|gasoil|petroleo''
      when kind=''fuel'' and term=''hibrido'' then ''hibrid|hybrid|phev''
      when kind=''fuel'' and term=''electrico'' then ''electric''
      when kind=''transmission'' and term=''manual'' then ''manual|mecanica|(^| )mt($| )''
      when kind=''transmission'' and term=''automatica'' then ''autom|cvt|dct|dsg|tiptronic|steptronic|(^| )at($| )''
      when kind=''drive'' and term in (''awd'',''4wd'',''4x4'') then ''awd|4wd|4x4|quattro|4matic|xdrive''
      when kind=''drive'' and term=''fwd'' then ''fwd|delantera''
      when kind=''drive'' and term=''rwd'' then ''rwd|trasera''
      when kind=''type'' and term=''suv'' then ''suv|todoterreno|todo terreno|jeep|crossover''
      when kind=''type'' and term=''sedan'' then ''sedan|automovil''
      when kind=''type'' and term=''camioneta'' then ''camioneta|pickup|pick-up|cabina''
      when kind=''type'' and term=''descapotable'' then ''descapotable|convertible|cabrio|roadster|spider|spyder''
      when kind=''type'' and term=''moto'' then ''moto|scooter''
      when kind=''type'' and term=''coupe'' then ''coupe''
      else null end;
    if pattern is null then
      if position(term in content)>0 then return true; end if;
    elsif content ~ pattern then return true;
    end if;
  end loop;
  return false;
end $$;

create or replace function public.get_grouped_vehicles(p_filters jsonb default ''{}'',p_page integer default 1,
  p_limit integer default 20,p_sort text default ''catalog'')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.*,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>''search'','''')='''' or position(public.normalized(p_filters->>''search'') in
    public.normalized(v.brand||'' ''||m.display_name||'' ''||v.model||'' ''||coalesce(v.version,'''')))>0)
  and (coalesce(p_filters->''brands'',''[]'')=''[]''::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->''brands'') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>''model'','''')='''' or public.normalized(m.model)=public.normalized(p_filters->>''model'')
    or public.normalized(m.display_name)=public.normalized(p_filters->>''model''))
  and (p_filters->>''year'' is null or v.year=(p_filters->>''year'')::integer)
  and (p_filters->>''minCc'' is null or v.engine_cc>=(p_filters->>''minCc'')::integer)
  and (p_filters->>''maxCc'' is null or v.engine_cc<=(p_filters->>''maxCc'')::integer)
  and (p_filters->>''minPermit'' is null or v.circulation_permit>=(p_filters->>''minPermit'')::numeric)
  and (p_filters->>''maxPermit'' is null or v.circulation_permit<=(p_filters->>''maxPermit'')::numeric)
  and public.matches_terms(v.fuel_type,p_filters->''fuelTypes'',''fuel'')
  and public.matches_terms(v.transmission,p_filters->''transmissions'',''transmission'')
  and public.matches_terms(coalesce(v.drivetrain,'''')||'' ''||coalesce(v.version,''''),p_filters->''drivetrains'',''drive'')
  and public.matches_terms(coalesce(v.vehicle_type,'''')||'' ''||coalesce(v.version,'''')||'' ''||v.model,p_filters->''vehicleTypes'',''type'')
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(to_jsonb(f)-''display_name'' order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort=''rating'' then rating end desc nulls last,
    case when p_sort=''rating'' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  ''groupedModels'',coalesce((select jsonb_agg(jsonb_build_object(
    ''id'',representative->>''id'',''modelId'',model_id,''brand'',brand,''model'',model,
    ''minYear'',min_year,''maxYear'',max_year,''totalVariants'',variants,''representativeVehicle'',representative,
    ''averageRating'',rating,''reviewCount'',review_count)) from page),''[]''::jsonb),
  ''totalModels'',(select count(*) from all_models),
  ''hasMore'',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;

create or replace function public.get_model_variants(p_model_id uuid default null,p_brand text default null,p_model text default null)
returns setof public.vehicles language sql stable security invoker set search_path=public,pg_temp as $$
  select v.* from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (p_model_id is not null and v.model_id=p_model_id) or
    (p_model_id is null and public.normalized(m.brand)=public.normalized(p_brand)
      and (public.normalized(m.model)=public.normalized(replace(p_model,''_'','' '')) or public.normalized(m.display_name)=public.normalized(p_model)))
  order by v.year desc,v.id
$$;
create or replace function public.get_vehicle_brands()
returns table(brand text,variants bigint) language sql stable security invoker set search_path=public,pg_temp as $$
  select brand,count(*) from public.vehicles group by brand order by count(*) desc,brand
$$;
grant execute on function public.get_grouped_vehicles(jsonb,integer,integer,text),
  public.get_model_variants(uuid,text,text),public.get_vehicle_brands() to anon,authenticated;

-- Functions not explicitly exposed must not acquire public invocation by default.
revoke all on function public.assign_vehicle_model(),public.assign_review_model(),
  public.invalidate_model_summaries(),public.handle_package_like_change(),public.check_package_limit(),
  public.handle_new_user(),public.handle_review_like_change(),public.normalize_favorite() from public;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values(''avatars'',''avatars'',true,2097152,array[''image/jpeg'',''image/png'',''image/webp''])
on conflict(id) do nothing;
create policy avatars_read on storage.objects for select to anon,authenticated using(bucket_id=''avatars'');
create policy avatars_insert on storage.objects for insert to authenticated
  with check(bucket_id=''avatars'' and (storage.foldername(name))[1]=auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using(bucket_id=''avatars'' and (storage.foldername(name))[1]=auth.uid()::text)
  with check(bucket_id=''avatars'' and (storage.foldername(name))[1]=auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using(bucket_id=''avatars'' and (storage.foldername(name))[1]=auth.uid()::text);

'],'reliability');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000200',array['begin;

create or replace function public.toggle_favorite(p_brand text,p_model text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid(); b text=upper(trim(p_brand)); m text=upper(trim(p_model));
begin
  if actor is null then raise insufficient_privilege using message=''Inicia sesión para guardar favoritos.''; end if;
  if coalesce(b,'''')='''' or coalesce(m,'''')='''' then raise exception ''El vehículo no es válido.''; end if;
  if not exists(select 1 from public.vehicle_models vm where public.normalized(vm.brand)=public.normalized(b)
    and (public.normalized(vm.model)=public.normalized(m) or public.normalized(vm.display_name)=public.normalized(m))) then
    raise exception ''El modelo ya no está disponible en el catálogo.'';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||b||''::''||m,0));
  if exists(select 1 from public.user_favorites f where f.user_id=actor and f.vehicle_brand=b and f.vehicle_model=m) then
    delete from public.user_favorites f where f.user_id=actor and f.vehicle_brand=b and f.vehicle_model=m;
    return false;
  end if;
  insert into public.user_favorites(user_id,vehicle_brand,vehicle_model) values(actor,b,m);
  return true;
end $$;
revoke all on function public.toggle_favorite(text,text) from public;
grant execute on function public.toggle_favorite(text,text) to authenticated;

create or replace function public.json_string_array(value jsonb)
returns boolean language sql immutable parallel safe set search_path=pg_catalog as $$
  select case when jsonb_typeof(value)=''array'' then not exists(
    select 1 from jsonb_array_elements(value) element where jsonb_typeof(element)<>''string'') else false end
$$;
alter table public.ai_summaries add constraint ai_summary_arrays_valid
  check(public.json_string_array(pros) and public.json_string_array(cons));

-- Complete attribution without downloading every vehicle variant.
create or replace function public.get_photo_credits()
returns table(id uuid,brand text,model text,image_url text,image_credit text,image_source_url text,
  image_license text,image_license_url text,image_changes text)
language sql stable security invoker set search_path=public,pg_temp as $$
  select distinct on (v.model_id,v.image_url) v.id,v.brand,v.model,v.image_url,v.image_credit,
    v.image_source_url,v.image_license,v.image_license_url,v.image_changes
  from public.vehicles v where v.image_url is not null order by v.model_id,v.image_url,v.id
$$;
grant execute on function public.get_photo_credits() to anon,authenticated;

'],'favorites_and_metadata');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000300',array['begin;
create or replace function public.toggle_review_like(p_review_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception ''Inicia sesión para continuar.''; end if;
  if not exists(select 1 from public.reviews where id=p_review_id) then raise exception ''La reseña ya no está disponible.''; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || p_review_id::text,0));
  delete from public.review_likes where user_id=actor and review_id=p_review_id;
  if found then return false; end if;
  insert into public.review_likes(user_id,review_id) values(actor,p_review_id);
  return true;
end $$;
revoke all on function public.toggle_review_like(uuid) from public;
grant execute on function public.toggle_review_like(uuid) to authenticated;
-- El cliente sólo modifica likes mediante la operación atómica.
revoke insert,update,delete on public.review_likes from anon,authenticated;

'],'review_likes');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000400',array['begin;
create table public.ai_generation_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  requests int not null default 0,
  primary key(user_id,day)
);
alter table public.ai_generation_usage enable row level security;
revoke all on public.ai_generation_usage from anon,authenticated;
grant all on public.ai_generation_usage to service_role;
create function public.consume_ai_budget(p_user_id uuid)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(''opicar-ai-budget-''||current_date::text,0));
  if coalesce((select sum(requests) from public.ai_generation_usage where day=current_date),0)>=50 then return false; end if;
  if coalesce((select requests from public.ai_generation_usage where day=current_date and user_id=p_user_id),0)>=5 then return false; end if;
  insert into public.ai_generation_usage(user_id,day,requests) values(p_user_id,current_date,1)
    on conflict(user_id,day) do update set requests=ai_generation_usage.requests+1;
  return true;
end $$;
revoke all on function public.consume_ai_budget(uuid) from public,anon,authenticated;
grant execute on function public.consume_ai_budget(uuid) to service_role;

'],'ai_budget');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000500',array['-- Sólo convertir a JSON las fichas de la página, no las 81.611 variantes del catálogo.
create or replace function public.get_grouped_vehicles(p_filters jsonb default ''{}'',p_page integer default 1,
  p_limit integer default 20,p_sort text default ''catalog'')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>''search'','''')='''' or position(public.normalized(p_filters->>''search'') in
    public.normalized(v.brand||'' ''||m.display_name||'' ''||v.model||'' ''||coalesce(v.version,'''')))>0)
  and (coalesce(p_filters->''brands'',''[]'')=''[]''::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->''brands'') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>''model'','''')='''' or public.normalized(m.model)=public.normalized(p_filters->>''model'')
    or public.normalized(m.display_name)=public.normalized(p_filters->>''model''))
  and (p_filters->>''year'' is null or v.year=(p_filters->>''year'')::integer)
  and (p_filters->>''minCc'' is null or v.engine_cc>=(p_filters->>''minCc'')::integer)
  and (p_filters->>''maxCc'' is null or v.engine_cc<=(p_filters->>''maxCc'')::integer)
  and (p_filters->>''minPermit'' is null or v.circulation_permit>=(p_filters->>''minPermit'')::numeric)
  and (p_filters->>''maxPermit'' is null or v.circulation_permit<=(p_filters->>''maxPermit'')::numeric)
  and public.matches_terms(v.fuel_type,p_filters->''fuelTypes'',''fuel'')
  and public.matches_terms(v.transmission,p_filters->''transmissions'',''transmission'')
  and public.matches_terms(coalesce(v.drivetrain,'''')||'' ''||coalesce(v.version,''''),p_filters->''drivetrains'',''drive'')
  and public.matches_terms(coalesce(v.vehicle_type,'''')||'' ''||coalesce(v.version,'''')||'' ''||v.model,p_filters->''vehicleTypes'',''type'')
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort=''rating'' then rating end desc nulls last,
    case when p_sort=''rating'' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  ''groupedModels'',coalesce((select jsonb_agg(jsonb_build_object(
    ''id'',representative,''modelId'',model_id,''brand'',brand,''model'',model,
    ''minYear'',min_year,''maxYear'',max_year,''totalVariants'',variants,''representativeVehicle'',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    ''averageRating'',rating,''reviewCount'',review_count)) from page),''[]''::jsonb),
  ''totalModels'',(select count(*) from all_models),
  ''hasMore'',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;
'],'catalog_performance');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000600',array['-- Sólo convertir a JSON las fichas de la página, no las 81.611 variantes del catálogo.
create or replace function public.get_grouped_vehicles(p_filters jsonb default ''{}'',p_page integer default 1,
  p_limit integer default 20,p_sort text default ''catalog'')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id
  where (coalesce(p_filters->>''search'','''')='''' or position(public.normalized(p_filters->>''search'') in
    public.normalized(v.brand||'' ''||m.display_name||'' ''||v.model||'' ''||coalesce(v.version,'''')))>0)
  and (coalesce(p_filters->''brands'',''[]'')=''[]''::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->''brands'') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>''model'','''')='''' or public.normalized(m.model)=public.normalized(p_filters->>''model'')
    or public.normalized(m.display_name)=public.normalized(p_filters->>''model''))
  and (p_filters->>''year'' is null or v.year=(p_filters->>''year'')::integer)
  and (p_filters->>''minCc'' is null or v.engine_cc>=(p_filters->>''minCc'')::integer)
  and (p_filters->>''maxCc'' is null or v.engine_cc<=(p_filters->>''maxCc'')::integer)
  and (p_filters->>''minPermit'' is null or v.circulation_permit>=(p_filters->>''minPermit'')::numeric)
  and (p_filters->>''maxPermit'' is null or v.circulation_permit<=(p_filters->>''maxPermit'')::numeric)
  and (coalesce(p_filters->''fuelTypes'',''[]'')=''[]''::jsonb or public.matches_terms(v.fuel_type,p_filters->''fuelTypes'',''fuel''))
  and (coalesce(p_filters->''transmissions'',''[]'')=''[]''::jsonb or public.matches_terms(v.transmission,p_filters->''transmissions'',''transmission''))
  and (coalesce(p_filters->''drivetrains'',''[]'')=''[]''::jsonb or public.matches_terms(coalesce(v.drivetrain,'''')||'' ''||coalesce(v.version,''''),p_filters->''drivetrains'',''drive''))
  and (coalesce(p_filters->''vehicleTypes'',''[]'')=''[]''::jsonb or public.matches_terms(coalesce(v.vehicle_type,'''')||'' ''||coalesce(v.version,'''')||'' ''||v.model,p_filters->''vehicleTypes'',''type''))
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
), page as (
  select * from all_models order by
    case when p_sort=''rating'' then rating end desc nulls last,
    case when p_sort=''rating'' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  ''groupedModels'',coalesce((select jsonb_agg(jsonb_build_object(
    ''id'',representative,''modelId'',model_id,''brand'',brand,''model'',model,
    ''minYear'',min_year,''maxYear'',max_year,''totalVariants'',variants,''representativeVehicle'',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    ''averageRating'',rating,''reviewCount'',review_count)) from page),''[]''::jsonb),
  ''totalModels'',(select count(*) from all_models),
  ''hasMore'',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;
'],'skip_unused_filters');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000700',array['begin;
alter table public.vehicles
  add column normalized_fuel text generated always as (public.normalized(fuel_type)) stored,
  add column normalized_transmission text generated always as (public.normalized(transmission)) stored,
  add column normalized_drive text generated always as (public.normalized(coalesce(drivetrain,'''')||'' ''||coalesce(version,''''))) stored,
  add column normalized_type text generated always as (public.normalized(coalesce(vehicle_type,'''')||'' ''||coalesce(version,'''')||'' ''||model)) stored;

create function public.filter_pattern(terms jsonb,kind text)
returns text language plpgsql immutable parallel safe set search_path=public,pg_temp as $$
declare term text; pattern text; combined text=''''; i integer; ch text;
begin
  if terms is null or terms=''[]''::jsonb then return null; end if;
  for term in select public.normalized(jsonb_array_elements_text(terms)) loop
    pattern=case
      when kind=''fuel'' and term=''gasolina'' then ''gasolina|bencina''
      when kind=''fuel'' and term=''diesel'' then ''diesel|gasoil|petroleo''
      when kind=''fuel'' and term=''hibrido'' then ''hibrid|hybrid|phev''
      when kind=''fuel'' and term=''electrico'' then ''electric''
      when kind=''transmission'' and term=''manual'' then ''manual|mecanica|(^| )mt($| )''
      when kind=''transmission'' and term=''automatica'' then ''autom|cvt|dct|dsg|tiptronic|steptronic|(^| )at($| )''
      when kind=''drive'' and term in (''awd'',''4wd'',''4x4'') then ''awd|4wd|4x4|quattro|4matic|xdrive''
      when kind=''drive'' and term=''fwd'' then ''fwd|delantera''
      when kind=''drive'' and term=''rwd'' then ''rwd|trasera''
      when kind=''type'' and term=''suv'' then ''suv|todoterreno|todo terreno|jeep|crossover''
      when kind=''type'' and term=''sedan'' then ''sedan|automovil''
      when kind=''type'' and term=''camioneta'' then ''camioneta|pickup|pick-up|cabina''
      when kind=''type'' and term=''descapotable'' then ''descapotable|convertible|cabrio|roadster|spider|spyder''
      when kind=''type'' and term=''moto'' then ''moto|scooter''
      when kind=''type'' and term=''coupe'' then ''coupe''
      else null end;

    if pattern is null then
      pattern='''';
      for i in 1..length(term) loop
        ch=substr(term,i,1);
        if position(ch in (chr(92)||''.^$|?*+()[]{}''))>0 then pattern=pattern||chr(92); end if;
        pattern=pattern||ch;
      end loop;
    end if;
    combined=combined||case when combined='''' then '''' else ''|'' end||''(''||pattern||'')'';
  end loop;
  return nullif(combined,'''');
end $$;
grant execute on function public.filter_pattern(jsonb,text) to anon,authenticated;

create or replace function public.get_grouped_vehicles(p_filters jsonb default ''{}'',p_page integer default 1,
  p_limit integer default 20,p_sort text default ''catalog'')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with options as materialized (
  select public.filter_pattern(p_filters->''fuelTypes'',''fuel'') fuel,
    public.filter_pattern(p_filters->''transmissions'',''transmission'') transmission,
    public.filter_pattern(p_filters->''drivetrains'',''drive'') drive,
    public.filter_pattern(p_filters->''vehicleTypes'',''type'') type
), filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id cross join options opt
  where (coalesce(p_filters->>''search'','''')='''' or position(public.normalized(p_filters->>''search'') in
    public.normalized(v.brand||'' ''||m.display_name||'' ''||v.model||'' ''||coalesce(v.version,'''')))>0)
  and (coalesce(p_filters->''brands'',''[]'')=''[]''::jsonb or exists(
    select 1 from jsonb_array_elements_text(p_filters->''brands'') b where public.normalized(b)=public.normalized(v.brand)))
  and (coalesce(p_filters->>''model'','''')='''' or public.normalized(m.model)=public.normalized(p_filters->>''model'')
    or public.normalized(m.display_name)=public.normalized(p_filters->>''model''))
  and (p_filters->>''year'' is null or v.year=(p_filters->>''year'')::integer)
  and (p_filters->>''minCc'' is null or v.engine_cc>=(p_filters->>''minCc'')::integer)
  and (p_filters->>''maxCc'' is null or v.engine_cc<=(p_filters->>''maxCc'')::integer)
  and (p_filters->>''minPermit'' is null or v.circulation_permit>=(p_filters->>''minPermit'')::numeric)
  and (p_filters->>''maxPermit'' is null or v.circulation_permit<=(p_filters->>''maxPermit'')::numeric)
  and (opt.fuel is null or v.normalized_fuel ~ opt.fuel)
  and (opt.transmission is null or v.normalized_transmission ~ opt.transmission)
  and (opt.drive is null or v.normalized_drive ~ opt.drive)
  and (opt.type is null or v.normalized_type ~ opt.type)
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
  where p_sort <> ''rating'' or coalesce(s.review_count,0)>0
), page as (
  select * from all_models order by
    case when p_sort=''rating'' then rating end desc nulls last,
    case when p_sort=''rating'' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  ''groupedModels'',coalesce((select jsonb_agg(jsonb_build_object(
    ''id'',representative,''modelId'',model_id,''brand'',brand,''model'',model,
    ''minYear'',min_year,''maxYear'',max_year,''totalVariants'',variants,''representativeVehicle'',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    ''averageRating'',rating,''reviewCount'',review_count)) from page),''[]''::jsonb),
  ''totalModels'',(select count(*) from all_models),
  ''hasMore'',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;

'],'precompute_filter_text');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000800',array['begin;
alter table public.vehicles
  add column normalized_brand text generated always as (public.normalized(brand)) stored,
  add column normalized_search text generated always as (public.normalized(brand||'' ''||public.model_display(brand,model)||'' ''||model||'' ''||coalesce(version,''''))) stored;
create index vehicles_normalized_brand_idx on public.vehicles(normalized_brand);
create or replace function public.get_grouped_vehicles(p_filters jsonb default ''{}'',p_page integer default 1,
  p_limit integer default 20,p_sort text default ''catalog'')
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
with options as materialized (
  select public.normalized(p_filters->>''search'') search,
    public.normalized(p_filters->>''model'') model,
    array(select public.normalized(jsonb_array_elements_text(coalesce(p_filters->''brands'',''[]'')))) brands,
    public.filter_pattern(p_filters->''fuelTypes'',''fuel'') fuel,
    public.filter_pattern(p_filters->''transmissions'',''transmission'') transmission,
    public.filter_pattern(p_filters->''drivetrains'',''drive'') drive,
    public.filter_pattern(p_filters->''vehicleTypes'',''type'') type
), filtered as (
  select v.id,v.model_id,v.brand,v.year,v.image_url,v.fiscal_valuation,m.display_name from public.vehicles v join public.vehicle_models m on m.id=v.model_id cross join options opt
  where (opt.search='''' or position(opt.search in v.normalized_search)>0)
  and (cardinality(opt.brands)=0 or v.normalized_brand=any(opt.brands))
  and (opt.model='''' or public.normalized(m.model)=opt.model or public.normalized(m.display_name)=opt.model)
  and (p_filters->>''year'' is null or v.year=(p_filters->>''year'')::integer)
  and (p_filters->>''minCc'' is null or v.engine_cc>=(p_filters->>''minCc'')::integer)
  and (p_filters->>''maxCc'' is null or v.engine_cc<=(p_filters->>''maxCc'')::integer)
  and (p_filters->>''minPermit'' is null or v.circulation_permit>=(p_filters->>''minPermit'')::numeric)
  and (p_filters->>''maxPermit'' is null or v.circulation_permit<=(p_filters->>''maxPermit'')::numeric)
  and (opt.fuel is null or v.normalized_fuel ~ opt.fuel)
  and (opt.transmission is null or v.normalized_transmission ~ opt.transmission)
  and (opt.drive is null or v.normalized_drive ~ opt.drive)
  and (opt.type is null or v.normalized_type ~ opt.type)
), grouped as (
  select f.model_id,min(f.brand) brand,min(f.display_name) model,min(f.year) min_year,max(f.year) max_year,count(*) variants,
    (array_agg(f.id order by (f.image_url is not null) desc,f.year desc,f.fiscal_valuation desc nulls last,f.id))[1] representative
  from filtered f group by f.model_id
), stats as (
  select model_id,round(avg(rating),1) rating,count(*) review_count from public.reviews group by model_id
), all_models as (
  select g.*,s.rating,coalesce(s.review_count,0) review_count from grouped g left join stats s using(model_id)
  where p_sort <> ''rating'' or coalesce(s.review_count,0)>0
), page as (
  select * from all_models order by
    case when p_sort=''rating'' then rating end desc nulls last,
    case when p_sort=''rating'' then review_count end desc,
    brand,model,model_id
  limit least(greatest(p_limit,1),100) offset (greatest(p_page,1)-1)*least(greatest(p_limit,1),100)
)
select jsonb_build_object(
  ''groupedModels'',coalesce((select jsonb_agg(jsonb_build_object(
    ''id'',representative,''modelId'',model_id,''brand'',brand,''model'',model,
    ''minYear'',min_year,''maxYear'',max_year,''totalVariants'',variants,''representativeVehicle'',(select to_jsonb(v) from public.vehicles v where v.id=representative),
    ''averageRating'',rating,''reviewCount'',review_count)) from page),''[]''::jsonb),
  ''totalModels'',(select count(*) from all_models),
  ''hasMore'',(greatest(p_page,1)*least(greatest(p_limit,1),100))<(select count(*) from all_models))
$$;

'],'precompute_search');
insert into supabase_migrations.schema_migrations(version,statements,name) values('20261029000900',array['begin;
-- Las correcciones editoriales de una variante deben conservar sus reseñas.
-- Una fusión que infrinja la reseña única falla y conserva ambas opiniones.
create or replace function public.sync_variant_review_model()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.reviews set model_id=new.model_id,updated_at=now() where vehicle_id=new.id;
  return new;
end $$;
-- model_id puede cambiar dentro del BEFORE trigger que normaliza marca/modelo.
drop trigger if exists sync_variant_review_model on public.vehicles;
create trigger sync_variant_review_model after update on public.vehicles
  for each row when(old.model_id is distinct from new.model_id)
  execute function public.sync_variant_review_model();
revoke all on function public.sync_variant_review_model() from public,anon,authenticated;

-- No depender de permisos implícitos del instalador para el catálogo y likes.
revoke all on public.vehicles,public.vehicle_models,public.review_likes from anon,authenticated;
grant select on public.vehicles,public.vehicle_models,public.review_likes to anon,authenticated;
revoke insert(is_admin),update(is_admin) on public.profiles from anon,authenticated;
revoke insert(likes_count),update(likes_count) on public.reviews,public.vehicle_packages from anon,authenticated;
alter table public.image_review_queue add column if not exists reviewed_at timestamptz;

'],'catalog_consistency');
notify pgrst,'reload schema';

$opicar_statements$; end $opicar_upgrade$;
