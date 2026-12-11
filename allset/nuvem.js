// AllSet · ponte com o Supabase (banco na nuvem).
// Entrega ao app o mesmo jeito de guardar dados que ele já usa:
//   db.collection(nome).doc(id).set(dados) / .delete() / db.collection(nome).onSnapshot(fn)
//   db.doc("colecao/id").set(dados) / .onSnapshot(fn)
// Tudo fica na tabela allset.documentos, separado por casa (família). As regras de segurança
// do banco (RLS) garantem que cada pessoa só lê e grava os dados da própria casa.

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const INTERVALO = 20000;      // de quanto em quanto tempo busca o que a família mudou (ms)
const MARGEM = 15000;         // folga na busca por data, para não perder gravações simultâneas (ms)
const PAGINA = 1000;

let sb = null, CONFIG = null;

/** Lê allset/config.js e prepara o cliente. Devolve false se o Supabase não estiver configurado. */
export async function iniciar(cliente) {
  if (cliente) { sb = cliente; return true; }          // usado nos testes
  try { ({ CONFIG } = await import('./config.js')); } catch (e) { return false; }
  const url = (CONFIG && CONFIG.supabaseUrl || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  const key = (CONFIG && (CONFIG.supabaseKey || CONFIG.supabaseAnonKey) || '').trim();
  if (!url || !key) return false;
  const { createClient } = await import(SUPABASE_JS);
  sb = createClient(url, key, { db: { schema: 'allset' } });
  return true;
}

function ok({ data, error }) {
  if (error) throw Object.assign(new Error(error.message || 'Erro no banco'), { code: error.code, status: error.status });
  return data;
}

const pessoa = u => u && { id: u.id, email: u.email || '', nome: (u.user_metadata && u.user_metadata.nome) || '' };

/* ---------------- conta ---------------- */
export async function usuarioAtual() {
  const { data } = await sb.auth.getSession();
  return pessoa(data && data.session && data.session.user);
}
export async function entrar(email, senha) {
  const d = ok(await sb.auth.signInWithPassword({ email, password: senha }));
  return pessoa(d.user);
}
/** Cria a conta. Devolve { usuario } se já entrou, ou { confirmar: true } se o Supabase pediu confirmação por e-mail. */
export async function criarConta(nome, email, senha) {
  const d = ok(await sb.auth.signUp({ email, password: senha, options: { data: { nome }, emailRedirectTo: location.href.split('#')[0] } }));
  if (d.session) return { usuario: pessoa(d.user) };
  return { confirmar: true };
}
export async function lembrarSenha(email) {
  ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }));
}
export async function sair() { try { await sb.auth.signOut(); } catch (e) {} }

/** Traduz os erros mais comuns do login. */
export function mensagemErro(e) {
  const m = String(e && e.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos e tente de novo.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Este e-mail já tem conta. Use “Entrar”.';
  if (m.includes('password')) return 'Senha fraca: use pelo menos 6 caracteres.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (m.includes('fetch') || m.includes('network')) return 'Sem conexão com o servidor. Verifique a internet.';
  return 'Não deu certo: ' + (e && e.message || 'erro desconhecido');
}

/* ---------------- casa (família) ---------------- */
const CONVITE_PENDENTE = 'allset-convite';
const limparCodigo = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Guarda um código de convite para usar assim que a pessoa entrar (ex.: digitado ao criar a conta). */
export function guardarConvite(codigo) {
  try { codigo ? localStorage.setItem(CONVITE_PENDENTE, limparCodigo(codigo)) : localStorage.removeItem(CONVITE_PENDENTE); } catch (e) {}
}
/**
 * Abre a casa de quem entrou: a última em que a pessoa entrou (a própria ou a de quem a convidou).
 * Na primeira vez, cria uma. Se havia um convite guardado, usa antes.
 * Devolve { casaId, avisoConvite } — avisoConvite explica se o convite não deu certo.
 */
export async function abrirCasa(nomeUsuario) {
  let avisoConvite = '';
  let pendente = null;
  try { pendente = localStorage.getItem(CONVITE_PENDENTE); } catch (e) {}
  if (pendente) {
    try { await entrarComConvite(pendente); avisoConvite = 'ok'; }
    catch (e) { avisoConvite = e.message; }
    guardarConvite(null);
  }
  const { data } = await sb.auth.getSession();
  const eu = data && data.session && data.session.user && data.session.user.id;
  const minhas = ok(await sb.from('membros_casa').select('casa_id').eq('user_id', eu).order('entrou_em', { ascending: false }).limit(1));
  if (minhas && minhas.length) return { casaId: minhas[0].casa_id, avisoConvite };
  const nova = ok(await sb.from('casas').insert({ nome: 'Casa de ' + (nomeUsuario || 'família') }).select('id').single());
  return { casaId: nova.id, avisoConvite };
}
/** Só o dono: gera um código de convite (vale 7 dias, para uma pessoa). */
export async function criarConvite(casaId) { return ok(await sb.rpc('criar_convite', { p_casa: casaId })); }
/** Entra na casa de quem convidou. */
export async function entrarComConvite(codigo) { return ok(await sb.rpc('entrar_com_convite', { p_codigo: limparCodigo(codigo) })); }
/** Quem está na casa: [{ user_id, nome, email, papel }] e qual é você. */
export async function membros(casaId) {
  const lista = ok(await sb.rpc('membros_da_casa', { p_casa: casaId })) || [];
  const { data } = await sb.auth.getSession();
  const eu = data && data.session && data.session.user && data.session.user.id;
  return lista.map(m => Object.assign({}, m, { eu: m.user_id === eu }));
}
export async function removerMembro(casaId, userId) { ok(await sb.rpc('remover_membro', { p_casa: casaId, p_user: userId })); }

/* ---------------- dados ---------------- */
/**
 * Cria o "db" do app para uma casa.
 * fixas: coleções só de leitura que vêm prontas no app (tipos de viagem, perfis e climas).
 */
export function criarDB(casaId, fixas = {}) {
  const docs = {};            // colecao -> { id -> dados }
  const ouvintes = {};        // colecao -> [fn]
  const ouvintesDoc = {};     // "colecao/id" -> [fn]
  let ultima = null, timer = null, carregado = null, parado = false;

  const col = n => (docs[n] = docs[n] || {});
  const snapCol = n => ({
    docs: Object.entries(col(n)).map(([id, d]) => ({ id, data: () => d })),
    metadata: { fromCache: false },
  });
  const snapDoc = (n, id) => {
    const d = col(n)[id];
    return { id, exists: d !== undefined, data: () => d };
  };
  function avisar(colecoes) {
    colecoes.forEach(n => {
      (ouvintes[n] || []).forEach(fn => { try { fn(snapCol(n)); } catch (e) { console.error(e); } });
      Object.keys(ouvintesDoc).filter(k => k.startsWith(n + '/')).forEach(k => {
        const id = k.slice(n.length + 1);
        (ouvintesDoc[k] || []).forEach(fn => { try { fn(snapDoc(n, id)); } catch (e) { console.error(e); } });
      });
    });
  }

  async function paginas(montar) {
    const linhas = [];
    for (let de = 0; ; de += PAGINA) {
      const parte = ok(await montar().range(de, de + PAGINA - 1));
      linhas.push(...parte);
      if (parte.length < PAGINA) return linhas;
    }
  }

  /** Busca o que mudou desde a última vez (ou tudo, na primeira) e as remoções. */
  async function atualizar() {
    const mudou = new Set();
    const desde = ultima ? new Date(Date.parse(ultima) - MARGEM).toISOString() : null;
    const linhas = await paginas(() => {
      let q = sb.from('documentos').select('colecao,doc_id,dados,atualizado_em').eq('casa_id', casaId);
      if (desde) q = q.gte('atualizado_em', desde);
      return q.order('atualizado_em', { ascending: true });
    });
    linhas.forEach(r => {
      if (JSON.stringify(col(r.colecao)[r.doc_id]) !== JSON.stringify(r.dados)) mudou.add(r.colecao);
      col(r.colecao)[r.doc_id] = r.dados;
      if (!ultima || r.atualizado_em > ultima) ultima = r.atualizado_em;
    });
    if (desde) {   // remoções: compara a lista de ids que existem no banco
      const ids = await paginas(() => sb.from('documentos').select('colecao,doc_id').eq('casa_id', casaId).order('colecao').order('doc_id'));
      const existe = new Set(ids.map(r => r.colecao + '/' + r.doc_id));
      Object.keys(docs).forEach(n => Object.keys(docs[n]).forEach(id => {
        if (!existe.has(n + '/' + id)) { delete docs[n][id]; mudou.add(n); }
      }));
    }
    return mudou;
  }

  function agendar() {
    clearTimeout(timer);
    if (parado) return;
    timer = setTimeout(async () => {
      if (document.visibilityState !== 'hidden') {
        try { avisar(await atualizar()); } catch (e) { console.warn('AllSet: não consegui atualizar', e); }
      }
      agendar();
    }, INTERVALO);
  }
  const aoVoltar = () => { if (document.visibilityState === 'visible' && carregado) atualizar().then(avisar).catch(() => {}); };
  document.addEventListener('visibilitychange', aoVoltar);

  async function gravar(n, id, dados) {
    if (fixas[n]) throw Object.assign(new Error('Somente leitura'), { code: 'invalid_argument' });
    const copia = JSON.parse(JSON.stringify(dados));
    const r = ok(await sb.from('documentos')
      .upsert({ casa_id: casaId, colecao: n, doc_id: String(id), dados: copia }, { onConflict: 'casa_id,colecao,doc_id' })
      .select('atualizado_em').single());
    col(n)[id] = copia;
    avisar([n]);
    return r;
  }
  async function apagar(n, id) {
    if (fixas[n]) throw Object.assign(new Error('Somente leitura'), { code: 'invalid_argument' });
    ok(await sb.from('documentos').delete().eq('casa_id', casaId).eq('colecao', n).eq('doc_id', String(id)));
    delete col(n)[id];
    avisar([n]);
  }

  function carregar() {
    if (!carregado) carregado = atualizar().then(() => { agendar(); });
    return carregado;
  }

  const db = {
    casaId,
    /** Espera a primeira leitura do banco. */
    pronto: carregar,
    parar() { parado = true; clearTimeout(timer); document.removeEventListener('visibilitychange', aoVoltar); },
    /** Busca agora o que a família mudou. */
    atualizar: () => atualizar().then(avisar),
    collection(n) {
      return {
        doc: id => ({ set: d => gravar(n, id, d), delete: () => apagar(n, id) }),
        onSnapshot(fn, erro) {
          if (fixas[n]) {
            const snap = { docs: Object.entries(fixas[n]).map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } };
            setTimeout(() => fn(snap), 0);
            return () => {};
          }
          (ouvintes[n] = ouvintes[n] || []).push(fn);
          carregar().then(() => fn(snapCol(n)), e => erro && erro(e));
          return () => { ouvintes[n] = ouvintes[n].filter(f => f !== fn); };
        },
      };
    },
    doc(caminho) {
      const [n, id] = caminho.split('/');
      return {
        set: d => gravar(n, id, d),
        delete: () => apagar(n, id),
        onSnapshot(fn, erro) {
          const k = n + '/' + id;
          (ouvintesDoc[k] = ouvintesDoc[k] || []).push(fn);
          carregar().then(() => fn(snapDoc(n, id)), e => erro && erro(e));
          return () => { ouvintesDoc[k] = ouvintesDoc[k].filter(f => f !== fn); };
        },
      };
    },
  };
  return db;
}

/** Chama fn quando a pessoa volta pelo link de "esqueci minha senha". */
export function aoRecuperarSenha(fn) {
  sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') fn(); });
}
export async function trocarSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); }
