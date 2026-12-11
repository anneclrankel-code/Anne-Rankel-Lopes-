// Supabase de mentira para testes: guarda tudo no localStorage e imita as regras de cada casa.
const L = k => JSON.parse(localStorage.getItem(k) || 'null');
const S = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = () => crypto.randomUUID();
function db() { const d = L('fake-db') || {}; d.casas = d.casas || []; d.membros = d.membros || []; d.documentos = d.documentos || []; d.convites = d.convites || []; return d; }
function sess() { return L('fake-session'); }
window.__fakeLog = [];
function q(table) {
  const st = { table, filters: [], op: 'select', order: [], range: null, limit: null, single: false, payload: null, ret: false };
  const b = {
    select(c) { if (st.op !== 'select') st.ret = true; return b; },
    eq(c, v) { st.filters.push(r => String(r[c]) === String(v)); return b; },
    gte(c, v) { st.filters.push(r => r[c] >= v); return b; },
    order(c, o) { st.order.push([c, o && o.ascending === false ? -1 : 1]); return b; },
    limit(n) { st.limit = n; return b; },
    range(a, z) { st.range = [a, z]; return b; },
    single() { st.single = true; return b; },
    insert(p) { st.op = 'insert'; st.payload = p; return b; },
    upsert(p, o) { st.op = 'upsert'; st.payload = p; return b; },
    delete() { st.op = 'delete'; return b; },
    then(res, rej) { return Promise.resolve().then(() => run(st)).then(res, rej); },
  };
  return b;
}
function run(st) {
  window.__fakeLog.push(st.op + ' ' + st.table);
  const s = sess(); if (!s) return { data: null, error: { message: 'JWT missing', status: 401 } };
  const me = s.user.id, d = db();
  const minhas = new Set(d.membros.filter(m => m.user_id === me).map(m => m.casa_id));
  if (st.table === 'casas') {
    if (st.op === 'insert') {
      const c = { id: uid(), nome: st.payload.nome, criada_por: me, criada_em: new Date().toISOString() };
      d.casas.push(c); d.membros.push({ casa_id: c.id, user_id: me, papel: 'dono', entrou_em: new Date().toISOString() }); S('fake-db', d);
      return { data: st.single ? { id: c.id } : [{ id: c.id }], error: null };
    }
    let rows = d.casas.filter(c => minhas.has(c.id));
    rows.sort((a, b) => a.criada_em < b.criada_em ? -1 : 1);
    if (st.limit) rows = rows.slice(0, st.limit);
    return { data: rows.map(r => ({ id: r.id })), error: null };
  }
  if (st.table === 'membros_casa') {
    let rows = d.membros.filter(m => minhas.has(m.casa_id)).filter(r => st.filters.every(f => f(r)));
    rows = rows.slice().sort((a, b) => { for (const [c, o] of st.order) { if (a[c] < b[c]) return -o; if (a[c] > b[c]) return o; } return 0; });
    if (st.limit) rows = rows.slice(0, st.limit);
    return { data: rows.map(r => ({ casa_id: r.casa_id })), error: null };
  }
  if (st.table === 'documentos') {
    if (st.op === 'upsert') {
      const p = st.payload; if (!minhas.has(p.casa_id)) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      const now = new Date().toISOString();
      const i = d.documentos.findIndex(r => r.casa_id === p.casa_id && r.colecao === p.colecao && r.doc_id === p.doc_id);
      const row = { ...p, atualizado_em: now };
      if (i >= 0) d.documentos[i] = row; else d.documentos.push(row);
      S('fake-db', d); return { data: { atualizado_em: now }, error: null };
    }
    let rows = d.documentos.filter(r => minhas.has(r.casa_id)).filter(r => st.filters.every(f => f(r)));
    if (st.op === 'delete') { d.documentos = d.documentos.filter(r => !rows.includes(r)); S('fake-db', d); return { data: null, error: null }; }
    rows = rows.slice().sort((a, b) => { for (const [c, o] of st.order) { if (a[c] < b[c]) return -o; if (a[c] > b[c]) return o; } return 0; });
    if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1);
    return { data: JSON.parse(JSON.stringify(rows)), error: null };
  }
  return { data: null, error: { message: 'tabela desconhecida ' + st.table } };
}
export function createClient(url, key, opts) {
  window.__fakeCreated = { url, key, opts };
  const auth = {
    async getSession() { return { data: { session: sess() }, error: null }; },
    async signInWithPassword({ email, password }) {
      const u = (L('fake-users') || []).find(x => x.email === email);
      if (!u || u.password !== password) return { data: {}, error: { message: 'Invalid login credentials' } };
      const s = { user: { id: u.id, email, user_metadata: u.meta } }; S('fake-session', s); return { data: { user: s.user, session: s }, error: null };
    },
    async signUp({ email, password, options }) {
      const us = L('fake-users') || [];
      if (us.find(x => x.email === email)) return { data: {}, error: { message: 'User already registered' } };
      const u = { id: uid(), email, password, meta: options && options.data || {} }; us.push(u); S('fake-users', us);
      const s = { user: { id: u.id, email, user_metadata: u.meta } }; S('fake-session', s); return { data: { user: s.user, session: s }, error: null };
    },
    async signOut() { localStorage.removeItem('fake-session'); return { error: null }; },
    async resetPasswordForEmail() { return { data: {}, error: null }; },
    async updateUser() { return { data: {}, error: null }; },
    onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
  };
  const erro = m => ({ data: null, error: { message: m } });
  async function rpc(nome, a) {
    window.__fakeLog.push('rpc ' + nome);
    const s = sess(); if (!s) return erro('JWT missing');
    const me = s.user.id, d = db(), now = new Date().toISOString();
    const dono = c => d.membros.some(m => m.casa_id === c && m.user_id === me && m.papel === 'dono');
    const membro = c => d.membros.some(m => m.casa_id === c && m.user_id === me);
    if (nome === 'criar_convite') {
      if (!dono(a.p_casa)) return erro('Só quem criou a casa pode convidar.');
      const cod = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
      d.convites.push({ codigo: cod, casa_id: a.p_casa, usado: false }); S('fake-db', d); return { data: cod, error: null };
    }
    if (nome === 'entrar_com_convite') {
      const cv = d.convites.find(c => c.codigo === a.p_codigo && !c.usado);
      if (!cv) return erro('Código inválido ou vencido. Peça um novo convite.');
      const m = d.membros.find(x => x.casa_id === cv.casa_id && x.user_id === me);
      if (m) m.entrou_em = now; else d.membros.push({ casa_id: cv.casa_id, user_id: me, papel: 'membro', entrou_em: now });
      cv.usado = true;
      const vazias = d.casas.filter(k => k.criada_por === me && k.id !== cv.casa_id && !d.documentos.some(x => x.casa_id === k.id) && !d.membros.some(x => x.casa_id === k.id && x.user_id !== me)).map(k => k.id);
      d.casas = d.casas.filter(k => !vazias.includes(k.id)); d.membros = d.membros.filter(x => !vazias.includes(x.casa_id));
      S('fake-db', d); return { data: cv.casa_id, error: null };
    }
    if (nome === 'membros_da_casa') {
      if (!membro(a.p_casa)) return erro('Sem acesso a esta casa.');
      const us = L('fake-users') || [];
      return { data: d.membros.filter(m => m.casa_id === a.p_casa).map(m => { const u = us.find(x => x.id === m.user_id) || {}; return { user_id: m.user_id, nome: (u.meta || {}).nome || '', email: u.email, papel: m.papel }; }), error: null };
    }
    if (nome === 'remover_membro') {
      const alvo = d.membros.find(m => m.casa_id === a.p_casa && m.user_id === a.p_user);
      if (alvo && alvo.papel === 'dono') return erro('Quem criou a casa não pode ser removido.');
      if (a.p_user !== me && !dono(a.p_casa)) return erro('Só quem criou a casa pode remover alguém.');
      d.membros = d.membros.filter(m => m !== alvo); S('fake-db', d); return { data: null, error: null };
    }
    return erro('função desconhecida ' + nome);
  }
  return { auth, from: q, rpc };
}
