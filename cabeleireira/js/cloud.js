// Cópia na nuvem pelo Supabase (schema "salao"), no mesmo projeto da agenda da Fabi.
// Funciona como a planilha: o celular continua sendo o lugar principal dos dados, e o app
// envia a cópia completa quando tem internet (ou traz de volta, num celular novo).
import { CONFIG } from '../../js/config.js';

export const configured = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

let sb = null;
/** Só para os testes automáticos: usa um banco falso no lugar do Supabase. */
export function _useClientForTests(fake) { sb = fake; }
async function client() {
  if (sb) return sb;
  if (!configured) throw new Error('O banco de dados ainda não foi configurado (js/config.js).');
  if (!sb) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { db: { schema: 'salao' } });
  }
  return sb;
}

function fail(error, msg) {
  const net = /fetch|network|Failed to/i.test(error?.message || '');
  throw Object.assign(new Error(net ? 'Sem conexão com a nuvem. Confira a internet.' : msg || error.message), { code: net ? 'rede' : error?.code });
}
const check = ({ data, error }, msg) => { if (error) fail(error, msg); return data; };

// ------------------------------------------------------------------ login
export async function session() {
  if (!configured) return null;
  const c = await client();
  return (await c.auth.getSession()).data.session;
}

/** Entra com e-mail e senha e confere se o e-mail pode usar o Salão. */
export async function login(email, password) {
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) fail(error, 'E-mail ou senha incorretos.');
  if (!(await hasAccess())) {
    await c.auth.signOut();
    throw Object.assign(new Error('Este e-mail ainda não tem acesso ao Salão em Casa.'), { code: 'acesso' });
  }
}

export async function logout() {
  if (configured) await (await client()).auth.signOut();
}

export async function hasAccess() {
  return check(await (await client()).rpc('tenho_acesso')) === true;
}

// ------------------------------------------------------------------ app ⇄ banco
// O app usa nomes em inglês "camelCase"; o banco usa "snake_case". Dinheiro sempre em centavos.
const MAP = {
  types: { order: 'sort_order' },
  subtypes: { typeId: 'type_id', order: 'sort_order' },
  products: { typeId: 'type_id', subtypeId: 'subtype_id', packQty: 'pack_qty' },
  services: { order: 'sort_order' },
  visits: { hadAssistant: 'had_assistant', paidAt: 'paid_at', updatedAt: 'updated_at' },
};
const COLS = {
  types: ['id', 'name', 'order'],
  subtypes: ['id', 'typeId', 'name', 'fields', 'order'],
  products: ['id', 'name', 'typeId', 'subtypeId', 'traits', 'cost', 'packQty', 'unit'],
  services: ['id', 'category', 'name', 'price', 'order'],
  visits: ['id', 'client', 'date', 'items', 'adjust', 'paid', 'method', 'paidAt', 'hadAssistant', 'assistant', 'usage', 'deleted', 'updatedAt'],
};
// Ordem para gravar (tipos antes de subtipos antes de produtos, por causa das ligações entre eles).
export const TABLES = ['types', 'subtypes', 'products', 'services', 'visits'];

export function toRow(table, obj) {
  const row = {};
  for (const k of COLS[table]) {
    let v = obj[k];
    if (v === undefined) v = null;
    row[MAP[table][k] || k] = v;
  }
  if (table === 'visits' && !row.updated_at) row.updated_at = row.date;
  if (table === 'services' && row.category == null) row.category = 'Outros';
  for (const k of ['sort_order']) if (k in row && row[k] == null) row[k] = 0;
  return row;
}

export function fromRow(table, row) {
  const back = Object.fromEntries(Object.entries(MAP[table]).map(([a, b]) => [b, a]));
  const obj = {};
  for (const [k, v] of Object.entries(row)) obj[back[k] || k] = v;
  if ('packQty' in obj) obj.packQty = Number(obj.packQty) || 0;
  return obj;
}

/**
 * Envia a cópia completa do celular. Igual à planilha: se a nuvem tiver MAIS atendimentos
 * que o celular, recusa (code "menos"), a não ser com force — para um celular vazio não apagar a nuvem.
 */
export async function push(snapshot, force = false) {
  const c = await client();
  // Conta todos, inclusive os marcados como apagados (o app nunca tira atendimento da lista), igual à planilha.
  const remoteVisits = check(await c.from('visits').select('id'));
  if (!force && remoteVisits.length > (snapshot.visits || []).length) {
    throw Object.assign(new Error('A nuvem tem mais atendimentos que este celular.'), { code: 'menos' });
  }
  for (const t of TABLES) {
    const rows = (snapshot[t] || []).map((o) => toRow(t, o));
    if (rows.length) check(await c.from(t).upsert(rows, { onConflict: 'id' }));
  }
  // Apaga na nuvem o que foi apagado no celular (na ordem inversa, por causa das ligações).
  for (const t of [...TABLES].reverse()) {
    const keep = new Set((snapshot[t] || []).map((o) => String(o.id)));
    const remote = check(await c.from(t).select('id'));
    const gone = remote.map((r) => r.id).filter((id) => !keep.has(String(id)));
    if (gone.length) check(await c.from(t).delete().in('id', gone));
  }
}

/** Traz tudo da nuvem, no mesmo formato da cópia em arquivo. */
export async function pull() {
  const c = await client();
  const out = {};
  for (const t of TABLES) out[t] = check(await c.from(t).select('*')).map((r) => fromRow(t, r));
  return out;
}
