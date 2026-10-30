import {readFileSync,writeFileSync} from 'node:fs';
const remote=process.argv.includes('--remote');
const file=remote?'apps/mobile/.env':'apps/mobile/.env.local';
const env=Object.fromEntries(readFileSync(file,'utf8').split(/\r?\n/).filter(line=>/^[A-Z_][A-Z0-9_]*=/.test(line)).map(line=>{
  const at=line.indexOf('=');return [line.slice(0,at),line.slice(at+1).trim().replace(/^(['"])(.*)\1$/,'$2')];
}));
const base=env.EXPO_PUBLIC_SUPABASE_URL;
if(base!==(remote?'https://cvrlikwsihsvleqfddrd.supabase.co':'http://127.0.0.1:54321')) throw new Error('Destino inesperado.');
const key=env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const call=token=>fetch(base+'/functions/v1/generate-summary',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(30000)});
const disabled=await call(key), invalid=await call('invalid-token');
const result={checkedAt:new Date().toISOString(),environment:remote?'remote':'local',disabledStatus:disabled.status,invalidTokenStatus:invalid.status,paidGenerationPerformed:false};
const index=process.argv.indexOf('--output');
if(index>=0 && process.argv[index+1]) writeFileSync(process.argv[index+1],JSON.stringify(result,null,2)+'\n');
console.log(result);
if(disabled.status!==503 || invalid.status!==401) process.exitCode=1;
