begin;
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
commit;
