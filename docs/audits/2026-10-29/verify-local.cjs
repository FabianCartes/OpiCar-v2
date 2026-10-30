/* Read-only local audit checks. Never prints environment variable values. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const env = fs.readFileSync(path.join(root, 'apps/mobile/.env'), 'utf8');
const line = env.split(/\r?\n/).find(s => /^EXPO_PUBLIC_GEMINI_API_KEY\s*=/.test(s));
const value = line?.slice(line.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
console.log(JSON.stringify({ publicGeminiKeyConfigured: Boolean(value) }));
const diagnostics = fs.readFileSync(path.join(__dirname, 'evidence/typecheck.txt'), 'utf8').match(/error TS\d+/g) || [];
console.log(JSON.stringify({ typecheckDiagnostics: diagnostics.length }));

(async () => {
  try {
    const r = await fetch('http://localhost:8087', { signal: AbortSignal.timeout(15000) });
    const html = await r.text();
    const scripts = [...html.matchAll(/src="([^"]+)"/g)].map(m => m[1]);
    console.log(JSON.stringify({ localHttpStatus: r.status, scriptCount: scripts.length }));
    for (const src of scripts.filter(s => s.includes('.bundle')).slice(0, 1)) {
      const url = new URL(src, 'http://localhost:8087');
      if (url.origin !== 'http://localhost:8087') throw new Error('Unexpected script origin');
      const b = await fetch(url, { signal: AbortSignal.timeout(90000) });
      const body = await b.text();
      console.log(JSON.stringify({ localBundleStatus: b.status, characters: body.length }));
    }
  } catch (e) {
    console.log(JSON.stringify({ localHttpError: e.name, code: e.cause?.code }));
    process.exitCode = 1;
  }
})();
