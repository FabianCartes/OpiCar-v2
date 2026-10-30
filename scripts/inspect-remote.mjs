import {readFileSync,writeFileSync} from 'node:fs';
const env=Object.fromEntries(readFileSync('.env','utf8').split(/\r?\n/).filter(line=>/^\s*[A-Z_][A-Z0-9_]*\s*=/.test(line)).map(line=>{
  const at=line.indexOf('=');return [line.slice(0,at).trim(),line.slice(at+1).trim().replace(/^(['"])(.*)\1$/,'$2')];
}));
const base=env.SUPABASE_URL;
if(!base || !new URL(base).hostname.endsWith('.supabase.co')) throw new Error('Destino remoto no válido.');
const key=env.SUPABASE_SERVICE_ROLE_KEY;
if(!key) throw new Error('Falta la credencial de lectura administrativa.');
const headers={apikey:key,Authorization:'Bearer '+key};
const results={checkedAt:new Date().toISOString(),writesPerformed:false,tables:{},schema:{},buckets:[]};
const openapi=await fetch(base+'/rest/v1/',{headers:{...headers,Accept:'application/openapi+json'},signal:AbortSignal.timeout(15000)});
if(openapi.ok){
  const schema=await openapi.json();
  results.schema={status:openapi.status,paths:Object.keys(schema.paths||{}),columns:Object.fromEntries(Object.entries(schema.definitions||{}).map(([name,value])=>[name,Object.keys(value.properties||{})]))};
} else results.schema={status:openapi.status,error:await openapi.text()};
for(const table of ['vehicles','vehicle_models','profiles','reviews','review_likes','review_reports','ai_summaries','user_favorites','vehicle_packages','package_likes','image_review_queue']){
  const response=await fetch(base+'/rest/v1/'+table+'?select=*&limit=0',{method:'HEAD',headers:{...headers,Prefer:'count=exact'},signal:AbortSignal.timeout(15000)});
  results.tables[table]={status:response.status,count:response.headers.get('content-range')?.split('/')[1]||null};
}
const storage=await fetch(base+'/storage/v1/bucket',{headers,signal:AbortSignal.timeout(15000)});
if(storage.ok)results.buckets=(await storage.json()).map(bucket=>({id:bucket.id,public:bucket.public}));
else results.storageStatus=storage.status;
const out=JSON.stringify(results,null,2);
writeFileSync('docs/audits/2026-10-29/evidence/remote-schema-after.json',out+'\n');
console.log(out);
