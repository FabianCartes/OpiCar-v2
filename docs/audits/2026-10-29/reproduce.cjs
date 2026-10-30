/* Regression probes for the audit. Uses actual TS services with in-memory
 * Supabase/storage substitutes. No network, credentials, or database writes.
 * Assertions describe correct behavior; failures reproduce existing defects.
 * Run from repository root: node --test docs/audits/2026-10-29/reproduce.cjs
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');

function storage(seed = {}) {
  const values = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    getItem: async (k) => values.get(k) ?? null,
    setItem: async (k, v) => { values.set(k, v); },
    removeItem: async (k) => { values.delete(k); },
  };
}

function database(tables = {}, resolveOverride) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => { calls.push({ rpc: name, args }); return { data: null, error: null }; },
    from(table) {
      const q = { table, action: 'select', predicates: [], start: 0, end: Infinity, one: false };
      const builder = {
        select() { return this; },
        order() { return this; },
        or() { return this; },
        range(start, end) { q.start = start; q.end = end; return this; },
        eq(k, v) { q.predicates.push(r => r[k] === v); return this; },
        in(k, values) { q.predicates.push(r => values.includes(r[k])); return this; },
        ilike(k, pattern) {
          const expression = pattern.split('%').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
          const re = new RegExp(`^${expression}$`, 'i');
          q.predicates.push(r => re.test(r[k] ?? ''));
          return this;
        },
        gte(k, v) { q.predicates.push(r => r[k] >= v); return this; },
        lte(k, v) { q.predicates.push(r => r[k] <= v); return this; },
        not() { return this; },
        maybeSingle() { q.one = true; return this; },
        single() { q.one = true; return this; },
        insert(payload) { q.action = 'insert'; q.payload = payload; return this; },
        upsert(payload) { q.action = 'upsert'; q.payload = payload; return this; },
        update(payload) { q.action = 'update'; q.payload = payload; return this; },
        delete() { q.action = 'delete'; return this; },
        then(yes, no) {
          calls.push(q);
          const override = resolveOverride?.(q);
          if (override) return Promise.resolve(override).then(yes, no);
          const rows = (tables[table] || []).filter(r => q.predicates.every(p => p(r))).slice(q.start, q.end + 1);
          return Promise.resolve({ data: q.one ? rows[0] || null : rows, error: null }).then(yes, no);
        },
      };
      return builder;
    },
  };
}

function load(relative, db, disk = storage()) {
  const cache = new Map();
  function moduleAt(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const requireMock = name => {
      if (name.endsWith('/lib/supabase')) return { supabase: db };
      if (name === '@react-native-async-storage/async-storage') return { __esModule: true, default: disk };
      if (name.startsWith('.')) return moduleAt(path.resolve(path.dirname(file), name + '.ts'));
      throw new Error(`Unexpected import blocked: ${name}`);
    };
    vm.runInNewContext(code, {
      module, exports: module.exports, require: requireMock,
      process: { env: {} }, console: { log() {}, warn() {}, error() {} },
      fetch: () => { throw new Error('Network disabled in audit probes'); },
    }, { filename: file });
    return module.exports;
  }
  return moduleAt(path.join(root, relative));
}

const vehicle = (id, model = 'YARIS', extra = {}) => ({
  id, sii_code: id, brand: 'TOYOTA', model, year: 2025,
  valuation_year: 2026, ...extra,
});
const item = { brand: 'TOYOTA', model: 'YARIS' };
const packageRow = (extra = {}) => ({
  id: 'p1', user_id: 'alice', title: 'Private comparison', description: '',
  items: [item, { brand: 'KIA', model: 'RIO' }], likes_count: 10,
  created_at: '2026-10-01T00:00:00Z', is_public: true, ...extra,
});

test('AUD-06: catalog includes model 2001 instead of caching only the first 2000 rows', async () => {
  const rows = Array.from({ length: 2001 }, (_, i) => vehicle(`v${i}`, `MODEL${i}`));
  const { vehicleService } = load('apps/mobile/src/services/vehicleService.ts', database({ vehicles: rows }));
  const result = await vehicleService.getGroupedVehicles({ limit: 12 });
  assert.equal(result.totalModels, 2001);
});

test('AUD-07: requested model year is respected', async () => {
  const db = database({ vehicles: [vehicle('v1', 'OLD', { year: 2020 }), vehicle('v2', 'NEW')] });
  const { vehicleService } = load('apps/mobile/src/services/vehicleService.ts', db);
  const result = await vehicleService.getGroupedVehicles({ year: 2025 });
  assert.equal(result.groupedModels.length, 1);
  assert.equal(result.groupedModels[0].model, 'NEW');
});

test('AUD-08: opening a mapped Porsche model retrieves its original variants', async () => {
  const { vehicleService } = load('apps/mobile/src/services/vehicleService.ts', database({
    vehicles: [vehicle('porsche-gt3', 'GT3', { brand: 'PORSCHE' })],
  }));
  const catalog = await vehicleService.getGroupedVehicles({ brand: 'PORSCHE' });
  const variants = await vehicleService.getModelVariants('PORSCHE', catalog.groupedModels[0].model);
  assert.equal(variants.length, 1, 'Mapped label must retain the original model identity');
});

test('AUD-09: package create propagates a rejected remote insert', async () => {
  const db = database({}, q => q.action === 'insert' ? { data: null, error: { message: 'permission denied' } } : null);
  const { packageService } = load('apps/mobile/src/services/packageService.ts', db, storage({ '@opicar_custom_packages_v1': [] }));
  const result = await packageService.createPackage('alice', 'Alice', 'Test', '', [item, item]);
  assert.ok(result.error, 'Cannot report publication success when the server rejected it');
});

test('AUD-09: package update propagates a rejected remote update', async () => {
  const db = database({}, q => q.action === 'update' ? { data: null, error: { message: 'permission denied' } } : null);
  const { packageService } = load('apps/mobile/src/services/packageService.ts', db, storage({ '@opicar_custom_packages_v1': [] }));
  const result = await packageService.updatePackage('p1', 'alice', 'Test', '', [item, item]);
  assert.equal(result.success, false);
});

test('AUD-09: package delete propagates a rejected remote delete', async () => {
  const db = database({}, q => q.action === 'delete' ? { data: null, error: { message: 'permission denied' } } : null);
  const { packageService } = load('apps/mobile/src/services/packageService.ts', db, storage({ '@opicar_custom_packages_v1': [] }));
  assert.equal(await packageService.deletePackage('p1', 'alice'), false);
});

test('AUD-10: private local packages are not exposed to a different signed-in user', async () => {
  const disk = storage({ '@opicar_custom_packages_v1': [packageRow({ is_public: false })] });
  const { packageService } = load('apps/mobile/src/services/packageService.ts', database(), disk);
  const rows = await packageService.getPublicPackages('bob');
  assert.equal(rows.filter(p => p.user_id === 'alice' && p.is_public === false).length, 0);
});

test('AUD-11: removing a package like on a new device uses the server state', async () => {
  const db = database({
    vehicle_packages: [packageRow()], package_likes: [{ package_id: 'p1', user_id: 'bob' }],
  });
  const { packageService } = load('apps/mobile/src/services/packageService.ts', db);
  const rows = await packageService.getPublicPackages('bob');
  assert.equal(rows[0].user_has_liked, true);
  const result = await packageService.toggleLikePackage('p1', 'bob');
  assert.equal(result.liked, false);
});

test('AUD-12: an accepted local favorite survives a refresh after server rejection', async () => {
  const db = database({}, q => q.action === 'insert' ? { data: null, error: { message: 'permission denied' } } : null);
  const { favoriteService } = load('apps/mobile/src/services/favoriteService.ts', db);
  assert.equal((await favoriteService.toggleFavorite('alice', 'TOYOTA', 'YARIS')).isFavorite, true);
  const keys = await favoriteService.getFavoriteKeys('alice');
  assert.equal(keys.has('TOYOTA::YARIS'), true);
});

test('AUD-14: editing review content invalidates the cached AI summary', async () => {
  const db = database({ ai_summaries: [{
    vehicle_id: 'v1', verdict: 'OLD_REVIEW_VERDICT', pros: [], cons: [], based_on_review_count: 1,
  }] });
  const { geminiService } = load('apps/mobile/src/services/geminiService.ts', db);
  const summary = await geminiService.getOrGenerateAISummary(vehicle('v1'), [{
    id: 'r1', rating: 1, body: 'Edited review: engine failure', vehicle_id: 'v1', user_id: 'alice',
  }]);
  assert.notEqual(summary.verdict, 'OLD_REVIEW_VERDICT');
});

test('AUD-15: AI fallback does not fabricate a displacement for an electric vehicle', () => {
  const { geminiService } = load('apps/mobile/src/services/geminiService.ts', database());
  const summary = geminiService.createFallbackSummary(vehicle('ev', 'EV', { fuel_type: 'Eléctrico', engine_cc: null, transmission: null }), []);
  assert.equal(summary.pros.some(p => p.includes('1600 cc')), false);
});

test('CONTROL: a small catalog supports ordinary pagination', async () => {
  const rows = [vehicle('v1', 'A'), vehicle('v2', 'B'), vehicle('v3', 'C')];
  const { vehicleService } = load('apps/mobile/src/services/vehicleService.ts', database({ vehicles: rows }));
  const first = await vehicleService.getGroupedVehicles({ limit: 2 });
  const second = await vehicleService.getGroupedVehicles({ limit: 2, page: 2 });
  assert.equal(first.totalModels, 3);
  assert.equal(first.hasMore, true);
  assert.equal(second.groupedModels.length, 1);
  assert.equal(second.hasMore, false);
});

test('CONTROL: server favorites are read correctly', async () => {
  const db = database({ user_favorites: [{ user_id: 'alice', vehicle_brand: 'Toyota', vehicle_model: 'Yaris' }] });
  const { favoriteService } = load('apps/mobile/src/services/favoriteService.ts', db);
  assert.equal((await favoriteService.getFavoriteKeys('alice')).has('TOYOTA::YARIS'), true);
});

test('CONTROL: reviews reject ratings outside 1 to 5', async () => {
  const { reviewService } = load('apps/mobile/src/services/reviewService.ts', database());
  const result = await reviewService.createReview('v1', 'alice', 0, 'Invalid rating');
  assert.ok(result.error);
  assert.equal(result.review, null);
});
