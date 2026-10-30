import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const preflight=JSON.parse(readFileSync('docs/audits/2026-10-29/evidence/remote-preflight-parsed.json','utf8'));
if(preflight.duplicate_model_reviews.length) throw new Error('Primero hay que revisar las reseñas duplicadas.');
const tables=['vehicles','profiles','reviews','review_likes','review_reports','ai_summaries','vehicle_packages','package_likes','image_review_queue'];
const quote=value=>'"'+value.replaceAll('"','""')+'"';
const literal=value=>"'"+value.replaceAll("'","''")+"'";
const files=readdirSync('supabase/migrations').filter(name=>name.endsWith('.sql')).sort();
const migrations=files.map(name=>({name,sql:readFileSync('supabase/migrations/'+name,'utf8')}));
const fingerprint=table=>{
  const columns=preflight.columns.filter(column=>column.table_name===table).map(column=>quote(column.column_name)).join(',');
  return "(select jsonb_build_object('count',count(*),'digest',md5(coalesce(string_agg(md5(to_jsonb(original)::text),'' order by original.id),''))) from (select "+columns+" from public."+quote(table)+") original)";
};
// package_likes tiene una clave compuesta en el esquema antiguo y está vacío.
const checked=tables.filter(table=>table!=='package_likes');
const snapshot="select jsonb_build_object("+checked.map(table=>literal(table)+','+fingerprint(table)).join(',')+") as snapshot;";
writeFileSync('supabase/remote/data-snapshot.sql',snapshot+'\n');
let sql=`-- Actualización específica del esquema legado de OpiCar; ensayar antes de aplicar.
-- Una transacción: no elimina vehículos, usuarios, reseñas, resúmenes ni fotografías.
begin;
set local statement_timeout='120s';
set local lock_timeout='10s';
do $$ begin
  if to_regclass('public.vehicle_models') is not null then raise exception 'El esquema ya fue actualizado; usar migraciones posteriores.'; end if;
  if (select count(*) from public.vehicles)<>82034 or (select count(*) from public.reviews)<>5
    or (select count(*) from public.profiles)<>2 then raise exception 'Los datos cambiaron desde el respaldo; repetir diagnóstico y backup.'; end if;
  if exists(select 1 from public.vehicle_packages) or exists(select 1 from public.package_likes) then
    raise exception 'Aparecieron paquetes desde el respaldo; revisar antes de migrar.'; end if;
end $$;
create temporary table opicar_before_data as ${snapshot}
do $$ declare p record; begin
  for p in select schemaname,tablename,policyname from pg_policies
    where (schemaname='public' and tablename=any(array[${tables.map(literal).join(',')}]))
      or (schemaname='storage' and tablename='objects' and
        (coalesce(qual,'')||coalesce(with_check,'')) like '%avatars%')
  loop execute format('drop policy %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;
revoke all on ${tables.map(table=>'public.'+quote(table)).join(',')} from public,anon,authenticated;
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
`;
for(const migration of migrations){
  let source=migration.sql.replace(/^\s*(?:begin|commit);\s*$/gmi,'');
  for(const table of ['vehicle_packages','package_likes','image_review_queue'])
    source=source.replace('create table public.'+table+' (','create table if not exists public.'+table+' (');
  sql+='\n-- '+migration.name+'\n'+source+'\n';
}
sql+=`
update storage.buckets set file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='avatars';
create temporary table opicar_after_data as ${snapshot}
do $$ begin
  if (select snapshot from opicar_before_data) is distinct from (select snapshot from opicar_after_data) then
    raise exception 'La comprobación de conservación de datos falló. Se revierte la migración.';
  end if;
end $$;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations(version text primary key,statements text[],name text);
revoke all on schema supabase_migrations from public,anon,authenticated;
`;
for(const migration of migrations){
  const version=migration.name.split('_')[0], name=migration.name.slice(version.length+1,-4);
  sql+="insert into supabase_migrations.schema_migrations(version,statements,name) values("+literal(version)+",array["+literal(migration.sql)+"],"+literal(name)+");\n";
}
sql+="notify pgrst,'reload schema';\ncommit;\n";
writeFileSync('supabase/remote/upgrade-legacy.sql',sql);
// db query usa una sentencia preparada: encapsular todo en un DO atómico.
// EXECUTE permite las sentencias DDL del plan sin abrir otra transacción.
const body=sql.replace(/^\s*(?:begin|commit);\s*$/gmi,'');
if(body.includes('$opicar_upgrade$')||body.includes('$opicar_statements$')) throw new Error('Delimitador SQL en conflicto.');
writeFileSync('supabase/remote/upgrade-legacy-cli.sql','do $opicar_upgrade$ begin execute $opicar_statements$\n'+body+'\n$opicar_statements$; end $opicar_upgrade$;\n');
writeFileSync('supabase/schema.sql','-- Esquema de referencia. Para entornos nuevos usar supabase/migrations.\n'+migrations.map(m=>m.sql).join('\n'));
writeFileSync('docs/audits/2026-10-29/evidence/remote-upgrade-plan.json',JSON.stringify({migrations:files,transaction:true,preservesRowsAndOriginalValues:true,expectedCounts:preflight.counts},null,2));
console.log({migrations:files.length,bytes:sql.length,output:'supabase/remote/upgrade-legacy.sql'});
