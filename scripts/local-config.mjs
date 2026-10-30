import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export function localConfig() {
  const config = JSON.parse(execSync('npx --no-install supabase status -o json', {encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  if (config.API_URL !== 'http://127.0.0.1:54321') throw new Error('Esta herramienta sólo admite Supabase local en 127.0.0.1:54321.');
  return config;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = localConfig();
  const host = process.argv[2] || '127.0.0.1';
  if (!/^(127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.test(host)) throw new Error('Usa una dirección local de desarrollo.');
  writeFileSync('apps/mobile/.env.local', [
    '# Generado para Supabase local. No contiene claves de servicios externos.',
    'EXPO_PUBLIC_SUPABASE_URL=http://'+host+':54321',
    'EXPO_PUBLIC_SUPABASE_ANON_KEY='+config.ANON_KEY,
    'EXPO_PUBLIC_AI_GENERATION_ENABLED=false',''
  ].join('\n'));
  console.log('Aplicación configurada para Supabase local en '+host+'. IA de pago desactivada.');
}
