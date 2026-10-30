/* Read-only checks using ONLY the application's public Supabase key.
 * Does not read the root .env or use service-role, login, or mutation endpoints.
 * Only sanitized statuses, counts, and schema facts are printed.
 */
const fs = require('node:fs');
const path = require('node:path');
const envFile = path.resolve(__dirname, '../../../apps/mobile/.env');
const parsed = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/)
  .filter(line => /^\s*EXPO_PUBLIC_SUPABASE_(URL|ANON_KEY)\s*=/.test(line))
  .map(line => {
    const at = line.indexOf('=');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim().replace(/^(['"])(.*)\1$/, '$2')];
  }));
const base = parsed.EXPO_PUBLIC_SUPABASE_URL;
const key = parsed.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!base || !key) throw new Error('Missing public application configuration');
if (!base.startsWith('https://') || !new URL(base).hostname.endsWith('.supabase.co')) throw new Error('Unexpected destination');
const headers = { apikey: key, Authorization: `Bearer ${key}` };

async function inspect(label, suffix, count = false) {
  try {
    const response = await fetch(`${base}${suffix}`, {
      method: 'GET', headers: { ...headers, ...(count ? { Prefer: 'count=exact' } : {}) },
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => null);
    const result = { label, status: response.status, contentRange: response.headers.get('content-range') };
    if (!response.ok) result.error = body ? { code: body.code, message: body.message } : 'No JSON response';
    if (Array.isArray(body)) result.returnedRows = body.length;
    if (label === 'public_api_schema' && body?.paths) {
      result.paths = Object.keys(body.paths).filter(p => !p.startsWith('/rpc/'));
      result.rpcNames = Object.keys(body.paths).filter(p => p.startsWith('/rpc/'));
      result.profileUpdateColumns = Object.keys(body.definitions?.profiles?.properties || {});
    }
    console.log(JSON.stringify(result));
  } catch (error) { console.log(JSON.stringify({ label, error: error.cause?.code || error.name })); }
}

(async () => {
  await inspect('public_api_schema', '/rest/v1/');
  await inspect('vehicles_count', '/rest/v1/vehicles?select=id&limit=1', true);
  await inspect('vehicle_image_columns', '/rest/v1/vehicles?select=image_url,image_credit&limit=0');
  await inspect('favorites_table', '/rest/v1/user_favorites?select=user_id&limit=0');
  await inspect('packages_table', '/rest/v1/vehicle_packages?select=id,is_public&limit=0');
  await inspect('package_likes_table', '/rest/v1/package_likes?select=package_id&limit=0');
  await inspect('review_count', '/rest/v1/reviews?select=id&limit=1', true);
  await inspect('avatars_bucket', '/storage/v1/bucket/avatars');
})();
