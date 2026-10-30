import {readFileSync} from 'node:fs';
import {localConfig} from '../../scripts/local-config.mjs';

export function integrationConfig() {
  const project=process.env.OPICAR_INTEGRATION_REMOTE_PROJECT;
  if(!project) return {...localConfig(),environment:'local'};
  if(project!=='cvrlikwsihsvleqfddrd') throw new Error('Proyecto remoto de prueba no autorizado.');
  const readEnv=file=>Object.fromEntries(readFileSync(new URL(file,import.meta.url),'utf8')
    .split(/\r?\n/).filter(line=>/^\s*[A-Z_][A-Z0-9_]*\s*=/.test(line)).map(line=>{
      const at=line.indexOf('=');return [line.slice(0,at).trim(),line.slice(at+1).trim().replace(/^(['"])(.*)\1$/,'$2')];
    }));
  const env={...readEnv('../../.env'),...readEnv('../../apps/mobile/.env')};
  const url='https://'+project+'.supabase.co';
  if(env.SUPABASE_URL!==url || env.EXPO_PUBLIC_SUPABASE_URL!==url || !env.SUPABASE_SERVICE_ROLE_KEY || !env.EXPO_PUBLIC_SUPABASE_ANON_KEY)
    throw new Error('Configuración remota de prueba incompleta o incoherente.');
  return {API_URL:url,SERVICE_ROLE_KEY:env.SUPABASE_SERVICE_ROLE_KEY,ANON_KEY:env.EXPO_PUBLIC_SUPABASE_ANON_KEY,environment:'remote'};
}
