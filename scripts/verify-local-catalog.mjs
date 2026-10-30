import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {localConfig} from './local-config.mjs';
const require=createRequire(new URL('../apps/mobile/package.json',import.meta.url));
const {createClient}=require('@supabase/supabase-js');
const remote=process.argv.includes('--remote');
let config;
if(remote) {
  const env=Object.fromEntries(readFileSync('apps/mobile/.env','utf8').split(/\r?\n/).filter(line=>/^[A-Z_][A-Z0-9_]*=/.test(line)).map(line=>{
    const at=line.indexOf('=');return [line.slice(0,at),line.slice(at+1).trim().replace(/^(['"])(.*)\1$/,'$2')];
  }));
  if(env.EXPO_PUBLIC_SUPABASE_URL!=='https://cvrlikwsihsvleqfddrd.supabase.co') throw new Error('Destino remoto inesperado.');
  config={API_URL:env.EXPO_PUBLIC_SUPABASE_URL,ANON_KEY:env.EXPO_PUBLIC_SUPABASE_ANON_KEY};
} else config=localConfig();
const client=createClient(config.API_URL,config.ANON_KEY,{auth:{persistSession:false}});
const cases=[{}, {search:'Yaris'}, {brands:['TOYOTA']}, {year:2025},
  {vehicleTypes:['SUV'],fuelTypes:['Gasolina']},
  {transmissions:['Automática'],drivetrains:['AWD'],minCc:1500},
  {brands:['PORSCHE'],model:'911 GT3'}];
const results=[];
for(const filters of cases){
  const started=performance.now();
  const {data,error}=await client.rpc('get_grouped_vehicles',{p_filters:filters,p_limit:12});
  results.push({filters,durationMs:Math.round(performance.now()-started),totalModels:data?.totalModels,returnedModels:data?.groupedModels?.length,error:error?.code||null});
}
const count=await client.from('vehicles').select('id',{head:true,count:'exact'});
const output={checkedAt:new Date().toISOString(),environment:remote?'remote':'local',vehicles:count.count,results};
console.log(JSON.stringify(output,null,2));
if(process.argv[2] && !process.argv[2].startsWith('--')) writeFileSync(process.argv[2],JSON.stringify(output,null,2)+'\n');
if(count.error || results.some(result=>result.error)) process.exitCode=1;
