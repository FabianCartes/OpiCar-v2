-- Complete the catalog contract and protect all client-visible mutations.
-- Additive migration; existing duplicate reviews intentionally stop the migration.
begin;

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

create table public.vehicle_packages (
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

create table public.image_review_queue (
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

commit;
