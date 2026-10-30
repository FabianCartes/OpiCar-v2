begin;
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
commit;
