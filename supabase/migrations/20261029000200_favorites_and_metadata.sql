begin;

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

commit;
