begin;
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
commit;
