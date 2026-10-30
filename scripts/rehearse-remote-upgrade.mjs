import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {localConfig} from './local-config.mjs';
localConfig();
const folder=process.argv[2];if(!folder) throw new Error('Falta el directorio del backup.');
const database='opicar_rehearsal_'+randomBytes(8).toString('hex');
if(!/^opicar_rehearsal_[a-f0-9]+$/.test(database)) throw new Error('Nombre de ensayo no válido.');
const container='supabase_db_OpiCar-v2';
function docker(args,input){
  const result=spawnSync('docker',['exec',...(input?['-i']:[]),container,...args],{input,encoding:'utf8',maxBuffer:16*1024*1024});
  if(result.status!==0) throw new Error((result.stderr||result.error?.message||'Docker falló').slice(-5000));
  return result.stdout;
}
const psql=sql=>docker(['psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1','-At'],sql);
function jsonSql(value){const text=JSON.stringify(value);let delimiter;do{delimiter='$opicar_'+randomBytes(10).toString('hex')+'$';}while(text.includes(delimiter));return delimiter+text+delimiter+'::jsonb';}
docker(['createdb','-U','postgres','-T','template0',database]);
writeFileSync(path.join(folder,'rehearsal.json'),JSON.stringify({database,container},null,2));
let platform=docker(['pg_dump','-U','postgres','-d','postgres','--schema-only','--schema=auth','--schema=storage','--schema=extensions','--no-owner','--no-privileges']);
platform=platform.replace(/^CREATE TRIGGER[^;]*on_auth_user_created[^;]*;\s*$/gmi,'');
psql(platform);
psql(readFileSync(path.join(folder,'public-schema.sql'),'utf8'));
psql("grant usage on schema public to anon,authenticated,service_role;\nalter default privileges in schema public grant all on tables to anon,authenticated,service_role;");
const profiles=JSON.parse(readFileSync(path.join(folder,'profiles.json'),'utf8'));
psql("insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) select id,'rehearsal-'||id::text||'@example.test','{}','{}' from jsonb_to_recordset("+jsonSql(profiles.map(row=>({id:row.id})))+") as users(id uuid);");
for(const table of ['vehicles','profiles','reviews','review_likes','review_reports','ai_summaries','vehicle_packages','package_likes','image_review_queue']){
  const rows=JSON.parse(readFileSync(path.join(folder,table+'.json'),'utf8'));
  if(rows.length) psql("set session_replication_role=replica;insert into public."+table+" select * from jsonb_populate_recordset(null::public."+table+","+jsonSql(rows)+");set session_replication_role=origin;");
}
psql(readFileSync('supabase/remote/upgrade-legacy-cli.sql','utf8'));
const checks=psql(`select jsonb_build_object(
 'vehicles',(select count(*) from public.vehicles),'profiles',(select count(*) from public.profiles),
 'reviews',(select count(*) from public.reviews),'summaries',(select count(*) from public.ai_summaries),
 'models',(select count(*) from public.vehicle_models),
 'admin_update_blocked',not has_column_privilege('authenticated','public.profiles','is_admin','update'),
 'summary_writes_blocked',not has_table_privilege('authenticated','public.ai_summaries','insert'),
 'catalog_readable',has_table_privilege('anon','public.vehicles','select'),
 'history',(select count(*) from supabase_migrations.schema_migrations))`);
const result={checkedAt:new Date().toISOString(),database,localOnly:true,checks:JSON.parse(checks.trim())};
if(!result.checks.admin_update_blocked || !result.checks.summary_writes_blocked || result.checks.vehicles!==82034 || result.checks.reviews!==5) throw new Error('Falló la comprobación del ensayo.');
writeFileSync('docs/audits/2026-10-29/evidence/remote-upgrade-rehearsal.json',JSON.stringify(result,null,2));
console.log(result);
