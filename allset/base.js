// AllSet · base comum dos módulos da V2: dados, tela inicial e pedaços de tela reaproveitados.
// Carregado antes do script principal (index.html). As funções usam o estado do app só quando são chamadas.

/* ---------- registro dos módulos ---------- */
// Cada módulo: { id, nome, icone, resumo(), view(), acoes:{...}, input(e), submit(e), change(e) }
const MOD = {};
const ORDEM_MODULOS = ["viagens", "compras", "tarefas", "manutencao", "agenda", "convidados", "festaCompras"];

/* ---------- dados (uma coleção por módulo) ---------- */
// Com a base compartilhada (artefato no Claude): db.collection(nome). Sem ela: localStorage "allset-<nome>".
const COLECOES = ["compras", "tarefas", "manutencao", "agenda", "festas", "config"];
const COL = {};
COLECOES.forEach(n => { COL[n] = { docs: {}, dirty: new Set(), deleted: new Set(), timers: {}, chains: {}, versions: {} }; });
const lista = nome => Object.values(COL[nome].docs);
const pegar = (nome, id) => COL[nome].docs[id];
const cfg = k => COL.config.docs[k] || { id: k };

function gravar(nome, obj) {
  const c = COL[nome]; c.docs[obj.id] = obj;
  if (state.mode !== "db") { gravarLocal(nome); return; }
  const id = obj.id; c.dirty.add(id); c.versions[id] = (c.versions[id] || 0) + 1; const v = c.versions[id];
  clearTimeout(c.timers[id]);
  c.timers[id] = setTimeout(() => {
    const atual = c.docs[id]; if (!atual) return;
    const body = clone(atual);
    c.chains[id] = (c.chains[id] || Promise.resolve()).then(() => db.collection(nome).doc(id).set(body))
      .then(() => { if (c.versions[id] === v) c.dirty.delete(id); })
      .catch(e => { c.dirty.delete(id); erroEscrita(e); });
  }, 400);
}
function remover(nome, id) {
  const c = COL[nome]; delete c.docs[id]; c.deleted.add(id); c.dirty.delete(id); clearTimeout(c.timers[id]);
  if (state.mode !== "db") { gravarLocal(nome); return; }
  (c.chains[id] || Promise.resolve()).then(() => db.collection(nome).doc(id).delete()).catch(erroEscrita);
}
const gravarCfg = (k, patch) => gravar("config", Object.assign(cfg(k), patch, { id: k }));
function gravarLocal(nome) { try { localStorage.setItem("allset-" + nome, JSON.stringify(COL[nome].docs)); } catch (e) {} }

function iniciarColecoesDemo() {
  COLECOES.forEach(nome => {
    let raw = null;
    try { raw = localStorage.getItem("allset-" + nome); } catch (e) {}
    if (raw === null && STANDALONE && EXEMPLOS[nome]) { // primeira visita: exemplos para ver como funciona
      const docs = {}; EXEMPLOS[nome]().forEach(d => { docs[d.id] = d; });
      COL[nome].docs = docs; gravarLocal(nome);
    } else {
      try { COL[nome].docs = JSON.parse(raw || "{}") || {}; } catch (e) { COL[nome].docs = {}; }
    }
  });
}
function iniciarColecoesDB() {
  COLECOES.forEach(nome => {
    const c = COL[nome];
    db.collection(nome).onSnapshot(s => {
      const nd = {};
      s.docs.forEach(doc => { if (c.deleted.has(doc.id)) return; if (c.dirty.has(doc.id) && c.docs[doc.id]) { nd[doc.id] = c.docs[doc.id]; return; }
        nd[doc.id] = Object.assign(clone(doc.data()), { id: doc.id }); });
      c.dirty.forEach(id => { if (!nd[id] && c.docs[id]) nd[id] = c.docs[id]; });
      c.docs = nd; renderSeguro();
    }, () => {});
  });
}

/* ---------- exemplos da primeira visita (só na versão independente) ---------- */
const hojeMais = n => AL.somaDias(hoje(), n);
const EXEMPLOS = {
  tarefas: () => [
    { id: "t1", titulo: "Enviar relatório", grupo: "g-trabalho", feita: true, ordem: 1 },
    { id: "t2", titulo: "Reunião às 15h", grupo: "g-trabalho", prazo: hoje(), responsavel: "pa", ordem: 2 },
    { id: "t3", titulo: "Responder e-mails", grupo: "g-trabalho", ordem: 3 },
    { id: "t4", titulo: "Regar as plantas", grupo: "g-casa", repetir: "diaria", feitaEm: hoje(), ordem: 4 },
    { id: "t5", titulo: "Trocar filtro de água", grupo: "g-casa", repetir: "mensal", prazo: hojeMais(5), ordem: 5 },
    { id: "t6", titulo: "Pagar conta de luz", grupo: "g-casa", prazo: hojeMais(3), responsavel: "pm", ordem: 6 },
    { id: "t7", titulo: "Lição de casa", grupo: "g-davi", responsavel: "pd", repetir: "diaria", feitaEm: hoje(), ordem: 7 },
    { id: "t8", titulo: "Separar o uniforme", grupo: "g-davi", responsavel: "pd", feita: true, ordem: 8 },
  ],
  compras: () => [
    { id: "c1", nome: "Leite", qtd: 2, secao: "Frios e laticínios" }, { id: "c2", nome: "Pão francês", qtd: 1, secao: "Padaria" },
    { id: "c3", nome: "Bananas", qtd: 1, secao: "Hortifrúti" }, { id: "c4", nome: "Detergente", qtd: 2, secao: "Limpeza" },
  ],
  manutencao: () => [
    { id: "m1", titulo: "Vazamento na pia da cozinha", tipo: "problema", urgencia: "urgente", prioridade: "alta", custo: 25000, status: "pendente", criadoEm: hojeMais(-6) },
    { id: "m2", titulo: "Trocar tomada da sala", tipo: "reparo", urgencia: "mes", prioridade: "media", custo: 8000, status: "pendente", criadoEm: hojeMais(-3) },
    { id: "m3", titulo: "Pintar o quarto do Davi", tipo: "melhoria", urgencia: "espera", prioridade: "baixa", custo: 90000, status: "pendente", criadoEm: hojeMais(-2) },
  ],
  agenda: () => [
    { id: "a1", titulo: "Dentista do Davi", data: hojeMais(1), inicio: "14:00", fim: "15:00", local: "Clínica Sorriso", pessoas: ["pd", "pa"] },
    { id: "a2", titulo: "Futebol", data: hojeMais(2), inicio: "19:00", fim: "20:30", pessoas: ["pm"] },
  ],
  config: () => [
    { id: "tarefas", grupos: [{ id: "g-trabalho", nome: "Trabalho" }, { id: "g-casa", nome: "Casa" }, { id: "g-davi", nome: "Davi" }] },
    { id: "manutencao", orcamento: 50000 },
    { id: "compras", memoria: {
      cafe: { nome: "Café", secao: "Mercearia", vezes: 6 }, arroz: { nome: "Arroz", secao: "Mercearia", vezes: 4 },
      ovos: { nome: "Ovos", secao: "Hortifrúti", vezes: 5 }, "papel higienico": { nome: "Papel higiênico", secao: "Higiene", vezes: 3 } } },
  ],
};

/* ---------- pessoas da casa: cor de cada uma (agenda e filtros) ---------- */
const CORES_PESSOA = ["#0E8A7E", "#E0533F", "#7C5CFF", "#F59E0B", "#2F80ED", "#D9468F", "#4C9A2A", "#8D6E63"];
const corPessoa = id => { const i = casa.findIndex(p => p.id === id); return i < 0 ? "var(--pri)" : CORES_PESSOA[i % CORES_PESSOA.length]; };
const pessoa = id => casa.find(p => p.id === id);
const iconeDe = p => (p && perfis[p.perfil] && perfis[p.perfil].icone) || "🙂";
const nomePessoa = id => (pessoa(id) || {}).nome || "";

/* ---------- dinheiro (centavos) ---------- */
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const reais = c => BRL.format((Number(c) || 0) / 100);
function lerReais(txt) { // "1.200,50" → 120050
  let s = String(txt ?? "").replace(/[R$\s ]/g, ""); if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d{0,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}
const reaisCampo = c => c ? (c / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "";

/* ---------- datas ---------- */
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function dataCurta(s) {
  if (!s) return ""; const h0 = hoje();
  if (s === h0) return "hoje"; if (s === AL.somaDias(h0, 1)) return "amanhã"; if (s === AL.somaDias(h0, -1)) return "ontem";
  const [y, m, d] = s.split("-").map(Number);
  return `${SEM_CURTA[AL.diaSemana(s)]}, ${d} ${MES_CURTO[m - 1]}${y !== +h0.slice(0, 4) ? " " + y : ""}`;
}

/* ---------- pedaços de tela ---------- */
function cabecalho(titulo, sub, extra, voltar) {
  return `<header class="hdr"><button class="back" data-act="${voltar || "inicio"}" aria-label="Voltar">←</button>
    <div class="t"><h2>${titulo}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${extra || ""}</header>`;
}
/** Grupo com contador que recolhe quando fica completo (igual às subcategorias da mala). */
function grupoHTML(chave, titulo, ok, total, corpo, extra) {
  const completo = total > 0 && ok === total, fechado = estaFechado(chave, completo);
  return `<section class="grp ${completo ? "completo" : ""}"><h3><span class="tt"><button class="fold" data-act="colapsar" data-k="${esc(chave)}" data-c="${completo ? 1 : 0}" aria-expanded="${!fechado}">${fechado ? "▸" : "▾"} ${titulo}</button>${extra || ""}</span>
    <span>${completo ? "✓ " : ""}${ok}/${total}</span></h3>${fechado ? "" : `<div class="card list">${corpo}</div>`}</section>`;
}
const chipsHTML = (act, opcoes, atual, extra = "") => `<div class="chips ${extra}">${opcoes.map(([id, nome, ic]) =>
  `<button type="button" class="chip ${atual === id ? "on" : ""}" data-act="${act}" data-id="${esc(id)}" aria-pressed="${atual === id}">${ic ? ic + " " : ""}${esc(nome)}</button>`).join("")}</div>`;
const chipsMulti = (act, opcoes, marcados, extra = "") => `<div class="chips ${extra}">${opcoes.map(([id, nome, ic]) => { const on = marcados.includes(id);
  return `<button type="button" class="chip ${on ? "on" : ""}" data-act="${act}" data-id="${esc(id)}" aria-pressed="${on}">${ic ? ic + " " : ""}${esc(nome)}</button>`; }).join("")}</div>`;
const pessoasChips = (act, atual, comNinguem) => chipsHTML(act, (comNinguem ? [["", "Ninguém", "—"]] : []).concat(casa.map(p => [p.id, p.nome, iconeDe(p)])), atual || "");
const pessoasMulti = (act, marcados) => chipsMulti(act, casa.map(p => [p.id, p.nome, iconeDe(p)]), marcados || []);
function vazio(icone, titulo, texto) { return `<div class="empty"><div class="big">${icone}</div><b>${titulo}</b>${texto}</div>`; }

/* ---------- tela inicial ---------- */
function moduloResumo(id) { try { return MOD[id] && MOD[id].resumo ? MOD[id].resumo() : ""; } catch (e) { return ""; } }
function inicioView() {
  const nome = sessao && sessao.nome ? sessao.nome.split(" ")[0] : "";
  let h = `<header class="top"><div><p class="eyebrow">AllSet · Casa organizada</p><h1>${nome ? "Olá, " + esc(nome) + "!" : "Início"}</h1></div>
    <div class="top-acts">${botaoTema()}<button class="avatar" data-act="conta" aria-label="Minha conta">${esc(iniciais(sessao && sessao.nome))}</button></div></header>${bannerHTML()}`;
  // Hoje: o que a agenda tem para o dia
  const h0 = hoje(); const hj = MOD.agenda ? MOD.agenda.itensPeriodo(h0, h0) : [];
  h += `<button class="card hoje-card" data-act="abrirModulo" data-id="agenda"><div class="hoje-t"><b>Hoje</b><span>${esc(dataCurta2(h0))}</span></div>
    ${hj.length ? hj.slice(0, 4).map(i => `<div class="hoje-it"><i style="background:${i.cor}"></i><span>${i.diaInteiro ? "" : `<b>${esc(i.inicio)}</b> `}${esc(i.titulo)}</span></div>`).join("") + (hj.length > 4 ? `<div class="hoje-mais">+${hj.length - 4} na agenda</div>` : "")
      : `<div class="hoje-vazio">Nada marcado para hoje.</div>`}</button>`;
  h += `<div class="sec-t">Módulos</div><div class="mods">` + ORDEM_MODULOS.filter(id => MOD[id]).map(id => { const m = MOD[id]; const r = moduloResumo(id);
    return `<button class="card mod" data-act="abrirModulo" data-id="${id}"><span class="mod-ic">${m.icone}</span><b>${esc(m.nome)}</b><small>${r || esc(m.desc || "")}</small></button>`; }).join("")
    + `<button class="card mod" data-act="abrirModulo" data-id="casa"><span class="mod-ic">🏠</span><b>Casa</b><small>${casa.length} ${casa.length === 1 ? "pessoa ou pet" : "pessoas e pets"}</small></button></div>`;
  return h;
}
function dataCurta2(s) { const [y, m, d] = s.split("-").map(Number); return `${AL.SEMANA[AL.diaSemana(s)]}, ${d} de ${AL.MESES[m - 1]}`; }

MOD.viagens = { id: "viagens", nome: "Viagens", icone: "🧳", desc: "Mala da família",
  resumo: () => { const h0 = hoje(); const prox = Object.values(trips).filter(t => !t.fim || t.fim >= h0).sort((a, b) => (a.inicio || "9").localeCompare(b.inicio || "9"))[0];
    return prox ? esc(prox.nome) + (prox.inicio ? " · " + dataCurta(prox.inicio) : "") : "Nenhuma viagem marcada"; } };

/* ---------- roteamento das ações ---------- */
// Ações dos módulos usam o prefixo do módulo: data-act="compras:add"
function acaoModulo(act, el, e) {
  const [m, a] = act.split(":"); const mod = MOD[m];
  if (mod && mod.acoes && mod.acoes[a]) { mod.acoes[a](el, e); return true; }
  return false;
}
function abrirModulo(id) {
  if (id === "viagens") { state.view = "home"; state.tab = "viagens"; }
  else if (id === "casa") { state.view = "casa"; if (typeof carregarFamilia === "function") carregarFamilia(); }
  else { state.view = "mod"; state.modulo = id; const m = MOD[id]; m && m.abrir && m.abrir(); }
  render(); window.scrollTo(0, 0);
}
function viewModulo() {
  if (state.view === "casa") return cabecalho("Casa", "Pessoas e pets da casa") + casaView();
  const m = MOD[state.modulo]; return m ? m.view() : inicioView();
}
const eventoModulo = (tipo, e) => { const m = MOD[state.modulo]; return state.view === "mod" && m && m[tipo] ? m[tipo](e) : false; };
