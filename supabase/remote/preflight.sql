-- Sólo lectura. Ejecutar en el SQL Editor del proyecto existente.
-- No modifica usuarios, vehículos, reseñas, políticas ni permisos.
select jsonb_pretty(jsonb_build_object(
  'counts',jsonb_build_object(
    'vehicles',(select count(*) from public.vehicles),
    'profiles',(select count(*) from public.profiles),
    'reviews',(select count(*) from public.reviews),
    'packages',(select count(*) from public.vehicle_packages)
  ),
  'columns',(select jsonb_agg(to_jsonb(c)) from (
    select table_name,column_name,data_type,is_nullable,column_default
    from information_schema.columns where table_schema='public'
    order by table_name,ordinal_position
  ) c),
  'policies',(select jsonb_agg(to_jsonb(p)) from pg_policies p where schemaname in ('public','storage')),
  'table_grants',(select jsonb_agg(to_jsonb(g)) from information_schema.role_table_grants g
    where table_schema='public' and grantee in ('anon','authenticated','service_role','PUBLIC')),
  'column_grants',(select jsonb_agg(to_jsonb(g)) from information_schema.column_privileges g
    where table_schema='public' and grantee in ('anon','authenticated','service_role','PUBLIC')),
  'constraints',(select jsonb_agg(jsonb_build_object('table',c.conrelid::regclass::text,'name',c.conname,'definition',pg_get_constraintdef(c.oid)))
    from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public'),
  'triggers',(select jsonb_agg(jsonb_build_object('table',t.tgrelid::regclass::text,'name',t.tgname,'definition',pg_get_triggerdef(t.oid)))
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and not t.tgisinternal),
  'functions',(select jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),
    'security_definer',p.prosecdef,'settings',p.proconfig,'result',pg_get_function_result(p.oid)))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'),
  'duplicate_model_reviews',(select coalesce(jsonb_agg(to_jsonb(d)),'[]') from (
    select r.user_id,upper(trim(v.brand)) brand,upper(regexp_replace(replace(trim(v.model),'_',' '),'\s+',' ','g')) model,count(*) reviews
    from public.reviews r join public.vehicles v on v.id=r.vehicle_id
    group by r.user_id,upper(trim(v.brand)),upper(regexp_replace(replace(trim(v.model),'_',' '),'\s+',' ','g'))
    having count(*)>1
  ) d)
)) as opicar_preflight;
