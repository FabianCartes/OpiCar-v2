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
