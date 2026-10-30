const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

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


module.exports={load,database,storage};
