// Backup de datos de las tablas de OpiCar. No sustituye un pg_dump del esquema y Auth.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const env=Object.fromEntries(readFileSync('.env','utf8').split(/\r?\n/).filter(line=>/^\s*[A-Z_][A-Z0-9_]*\s*=/.test(line)).map(line=>{
  const at=line.indexOf('=');return [line.slice(0,at).trim(),line.slice(at+1).trim().replace(/^(['"])(.*)\1$/,'$2')];
}));
const base=env.SUPABASE_URL, key=env.SUPABASE_SERVICE_ROLE_KEY;
if(!base || !new URL(base).hostname.endsWith('.supabase.co') || !key) throw new Error('Configuración remota incompleta.');
const folder=path.join(tmpdir(),'opicar-remote-backup-'+new Date().toISOString().replace(/[:.]/g,'-'));
mkdirSync(folder,{recursive:false});
const tables=['vehicles','profiles','reviews','review_likes','review_reports','ai_summaries','vehicle_packages','package_likes','image_review_queue'];
const counts={};
for(const table of tables){
  const rows=[];
  const order=table==='package_likes'?'package_id.asc,user_id.asc':'id.asc';
  for(;;){
    const response=await fetch(base+'/rest/v1/'+table+'?select=*&order='+order+'&offset='+rows.length+'&limit=500',{
      headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(30000)});
    if(!response.ok) throw new Error(table+': HTTP '+response.status);
    const page=await response.json();
    if(!page.length) break;
    rows.push(...page);
  }
  writeFileSync(path.join(folder,table+'.json'),JSON.stringify(rows));
  counts[table]=rows.length;
  console.log(table+': '+rows.length+' filas respaldadas.');
}
writeFileSync(path.join(folder,'manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),projectHost:new URL(base).hostname,counts,scope:'public application tables; excludes Auth users and storage objects'},null,2));
console.log('Copia privada guardada en: '+folder);
