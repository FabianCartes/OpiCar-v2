import { spawnSync } from 'node:child_process';
import { localConfig } from './local-config.mjs';
const config=localConfig();
const result=spawnSync(process.env.OPICAR_PYTHON || 'python', ['scripts/import-local.py',...process.argv.slice(2)], {
  stdio:'inherit',env:{...process.env,LOCAL_SUPABASE_URL:config.API_URL,LOCAL_SUPABASE_KEY:config.SERVICE_ROLE_KEY}
});
if(result.error) console.error('No se pudo iniciar Python. Configura OPICAR_PYTHON con el ejecutable de tu entorno virtual.');
process.exit(result.status ?? 1);
