begin;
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
commit;
