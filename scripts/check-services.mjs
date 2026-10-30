import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function readEnv(relative) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .filter(line => /^\s*[A-Z_][A-Z0-9_]*\s*=/.test(line))
    .map(line => { const at = line.indexOf('='); return [line.slice(0, at).trim(), line.slice(at + 1).trim().replace(/^(['"])(.*)\1$/, '$2')]; }));
}
const env = { ...readEnv('.env'), ...readEnv('apps/mobile/.env'), ...(process.argv.includes('--remote') ? {} : readEnv('apps/mobile/.env.local')), ...process.env };
const results = [];
async function check(service, url, options = {}, inspect) {
  if (!url) { results.push({ service, state: 'not_configured' }); return; }
  try {
    const started = Date.now();
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
    const record = { service, state: response.ok ? 'operational' : 'http_error', status: response.status, durationMs: Date.now() - started };
    if (inspect && response.ok) Object.assign(record, inspect(await response.json()));
    results.push(record);
  } catch (error) {
    results.push({ service, state: 'unreachable', reason: error.cause?.code || error.name });
  }
}
const base = env.EXPO_PUBLIC_SUPABASE_URL;
const publicKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const safeSupabase = base && (new URL(base).hostname.endsWith('.supabase.co') || ['localhost', '127.0.0.1', '10.0.2.2'].includes(new URL(base).hostname));
if (base && !safeSupabase) throw new Error('Unexpected Supabase destination');
const supaHeaders = { apikey: publicKey || '', Authorization: `Bearer ${publicKey || ''}` };
const geminiKey = env.GEMINI_API_KEY || env.EXPO_PUBLIC_GEMINI_API_KEY;
const cloudConfigured = env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET;
const imageCacheFile = path.join(root,'scratch/catalog_images_cache.json');
const imageCache = fs.existsSync(imageCacheFile) ? JSON.parse(fs.readFileSync(imageCacheFile,'utf8')) : {};
const deliveryUrl = Object.values(imageCache).map(item=>item?.full_url).find(url=>typeof url==='string' && url.startsWith('https://res.cloudinary.com/'));
await Promise.all([
  check('wikimedia_api','https://commons.wikimedia.org/w/api.php?action=query&meta=siteinfo&format=json',{headers:{'User-Agent':'OpiCar-local-service-check/1.0'}}),
  check('cloudinary_delivery',deliveryUrl),
  check('supabase_auth', safeSupabase && publicKey ? `${base}/auth/v1/settings` : null, { headers: supaHeaders }, body => ({ emailEnabled: body.external?.email ?? null, googleEnabled: body.external?.google ?? null })),
  check('supabase_database', safeSupabase && publicKey ? `${base}/rest/v1/vehicles?select=id&limit=1` : null, { headers: { ...supaHeaders, Prefer: 'count=exact' } }, body => ({ sampleRows: Array.isArray(body) ? body.length : null })),
  check('supabase_storage', safeSupabase && publicKey ? `${base}/storage/v1/status` : null, { headers: supaHeaders }),
  check('cloudinary_admin', cloudConfigured ? `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/ping` : null, { headers: cloudConfigured ? { Authorization: `Basic ${Buffer.from(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`).toString('base64')}` } : {} }),
  check('gemini_models_readonly', geminiKey ? 'https://generativelanguage.googleapis.com/v1beta/models' : null, { headers: geminiKey ? { 'x-goog-api-key': geminiKey } : {} }, body => ({ availableModels: body.models?.length ?? 0 })),
]);
results.sort((a, b) => a.service.localeCompare(b.service));
const output = JSON.stringify({ checkedAt: new Date().toISOString(), supabaseEnvironment: base && new URL(base).hostname.endsWith('.supabase.co') ? 'remote' : 'local', writesPerformed: false, paidGenerationPerformed: false, results }, null, 2);
console.log(output);
const outputArg = process.argv.indexOf('--output');
if (outputArg >= 0 && process.argv[outputArg + 1]) fs.writeFileSync(path.resolve(root, process.argv[outputArg + 1]), output + '\n');
process.exitCode = results.some(result => ['unreachable', 'http_error'].includes(result.state)) ? 1 : 0;
