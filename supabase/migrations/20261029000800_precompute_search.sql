begin;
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
commit;
