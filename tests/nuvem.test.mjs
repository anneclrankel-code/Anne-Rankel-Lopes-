import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../cabeleireira/js/logic.js';
import { toRow, fromRow, TABLES } from '../cabeleireira/js/cloud.js';

test('nuvem: atendimento vai para o banco em snake_case e volta igual', () => {
  const v = {
    id: 'v1', client: 'Maria', date: '2026-12-03T14:00:00.000Z', items: [{ name: 'Escova', price: 5000, serviceId: 's1' }],
    adjust: -500, paid: true, method: 'pix', paidAt: '2026-12-03T15:00:00.000Z', hadAssistant: true, assistant: 2000,
    usage: [{ productId: 'p1', name: 'Água 30 vol', qty: 30, unit: 'ml', cost: 300 }], deleted: false, updatedAt: '2026-12-03T15:00:00.000Z',
  };
  const row = toRow('visits', v);
  assert.equal(row.had_assistant, true);
  assert.equal(row.paid_at, v.paidAt);
  assert.equal(row.updated_at, v.updatedAt);
  assert.ok(!('hadAssistant' in row));
  assert.deepEqual(fromRow('visits', row), v);
});

test('nuvem: atendimento sem data de atualização usa a data do atendimento', () => {
  const row = toRow('visits', { id: 'v2', client: 'Ana', date: '2026-12-01T10:00:00.000Z', items: [] });
  assert.equal(row.updated_at, '2026-12-01T10:00:00.000Z');
  assert.equal(row.method, null);
});

test('nuvem: catálogo e serviços mantêm ligações e ordem', () => {
  const c = L.defaultCatalog();
  const sub = c.subtypes[0];
  const r = toRow('subtypes', sub);
  assert.equal(r.type_id, sub.typeId);
  assert.equal(r.sort_order, sub.order);
  assert.deepEqual(fromRow('subtypes', r), sub);
  const p = { id: 'p1', name: 'Água 30 vol', typeId: 't1', subtypeId: 't1-1', traits: [{ name: 'Volume', value: '30' }], cost: 2500, packQty: 900, unit: 'ml' };
  const pr = toRow('products', p);
  assert.equal(pr.pack_qty, 900);
  assert.deepEqual(fromRow('products', { ...pr, pack_qty: '900' }), p); // o banco devolve numeric como texto
  const s = { id: 's1', category: 'Cabelo', name: 'Escova', price: 5000, order: 3 };
  assert.deepEqual(fromRow('services', toRow('services', s)), s);
});

test('nuvem: grava tipos antes de subtipos e produtos', () => {
  assert.ok(TABLES.indexOf('types') < TABLES.indexOf('subtypes'));
  assert.ok(TABLES.indexOf('subtypes') < TABLES.indexOf('products'));
});

test('nuvem: o que volta do banco passa na validação da cópia', () => {
  const snap = {
    services: [{ id: 's1', category: 'Cabelo', name: 'Escova', price: 5000, order: 0 }],
    visits: [{ id: 'v1', client: 'Maria', date: '2026-12-03T14:00:00.000Z', items: [{ name: 'Escova', price: 5000, serviceId: 's1' }], adjust: 0, paid: false, deleted: false }],
    ...L.defaultCatalog(), products: [],
  };
  const fromDb = Object.fromEntries(TABLES.map((t) => [t, (snap[t] || []).map((o) => fromRow(t, toRow(t, o)))]));
  const clean = L.validateBackup(fromDb);
  assert.equal(clean.visits.length, 1);
  assert.equal(clean.services[0].price, 5000);
  assert.equal(clean.types.length, snap.types.length);
});

// ---- envio e volta, com um banco falso que imita o supabase-js ----
import { push, pull, _useClientForTests } from '../cabeleireira/js/cloud.js';

function fakeSupabase() {
  const db = { types: new Map(), subtypes: new Map(), products: new Map(), services: new Map(), visits: new Map() };
  const from = (t) => ({
    select: async () => ({ data: [...db[t].values()].map((r) => structuredClone(r)), error: null }),
    upsert: async (rows) => {
      for (const r of rows) {
        if (t === 'subtypes' && !db.types.has(r.type_id)) return { data: null, error: { message: 'FK subtypes.type_id' } };
        db[t].set(r.id, structuredClone(r));
      }
      return { data: null, error: null };
    },
    delete: () => ({ in: async (_c, ids) => { ids.forEach((id) => db[t].delete(id)); return { data: null, error: null }; } }),
  });
  return { db, from, rpc: async () => ({ data: true, error: null }), auth: {} };
}

const snapshot = (visits) => ({
  services: [{ id: 's1', category: 'Cabelo', name: 'Escova', price: 5000, order: 0 }],
  visits, ...L.defaultCatalog(), products: [{ id: 'p1', name: 'Água 30 vol', typeId: 't1', subtypeId: 't1-1', traits: [], cost: 2500, packQty: 900, unit: 'ml' }],
});
const visita = (id, extra = {}) => ({ id, client: 'Cliente ' + id, date: '2026-12-03T14:00:00.000Z', items: [{ name: 'Escova', price: 5000, serviceId: 's1' }], adjust: 0, paid: false, deleted: false, ...extra });

test('nuvem: envia, traz de volta e apaga na nuvem o que saiu do celular', async () => {
  const f = fakeSupabase(); _useClientForTests(f);
  await push(snapshot([visita('v1'), visita('v2')]));
  assert.equal(f.db.visits.size, 2);
  assert.equal(f.db.products.get('p1').pack_qty, 900);
  const back = await pull();
  assert.equal(back.visits.length, 2);
  assert.equal(L.validateBackup(back).products[0].packQty, 900);
  // serviço apagado no celular some da nuvem; atendimento apagado fica marcado como apagado
  const snap = snapshot([visita('v1'), visita('v2', { deleted: true })]); snap.services = [];
  await push(snap);
  assert.equal(f.db.services.size, 0);
  assert.equal(f.db.visits.get('v2').deleted, true);
});

test('nuvem: celular com menos atendimentos não apaga a nuvem (a não ser forçando)', async () => {
  const f = fakeSupabase(); _useClientForTests(f);
  await push(snapshot([visita('v1'), visita('v2'), visita('v3')]));
  await assert.rejects(push(snapshot([visita('v1')])), (e) => e.code === 'menos');
  assert.equal(f.db.visits.size, 3);
  await push(snapshot([visita('v1')]), true);
  assert.equal(f.db.visits.size, 1);
});
