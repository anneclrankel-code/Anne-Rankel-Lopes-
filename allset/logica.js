// AllSet · regras dos módulos da V2 (sem tela e sem banco), para poder testar.
// Funciona no navegador (window.AL) e nos testes (carregado com vm).
(function (root) {
  "use strict";
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  const pad = n => String(n).padStart(2, "0");
  const ymdDe = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const dataDe = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const somaDias = (s, n) => { const d = dataDe(s); d.setDate(d.getDate() + n); return ymdDe(d); };
  const diaSemana = s => dataDe(s).getDay(); // 0 = domingo
  const inicioSemana = s => somaDias(s, -diaSemana(s));
  const minutos = h => { if (!h) return null; const m = /^(\d{1,2}):(\d{2})$/.exec(h); return m ? +m[1] * 60 + +m[2] : null; };

  // ---------- texto: "2 leites, pão e 3 maçãs" ----------
  const NUMS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, duzia: 12 };
  function partesDoTexto(texto) {
    let s = String(texto || "").trim().replace(/[.!?]+$/, "");
    s = s.replace(/^(por favor[, ]*)?(adicion\w*|coloc\w*|inclu\w*|p[oô]e|bota|comprar|preciso (de )?comprar)\s+/i, "");
    return s.split(/\s*,\s*|\s+e\s+|\s*;\s*/i).map(p => p.trim()).filter(Boolean).map(p => {
      let qtd = 1; const m = p.match(/^(\d+|\S+)\s+(?:de\s+)?(.+)$/i);
      if (m) { const w = norm(m[1]); if (/^\d+$/.test(w)) { qtd = Math.min(999, +w); p = m[2]; } else if (NUMS[w]) { qtd = NUMS[w]; p = m[2]; } }
      return { nome: p.charAt(0).toUpperCase() + p.slice(1), qtd: Math.max(1, qtd) };
    });
  }

  // ---------- 2. Lista de compras ----------
  const SECOES = [
    ["Hortifrúti", "🥬"], ["Padaria", "🥖"], ["Açougue e peixaria", "🥩"], ["Frios e laticínios", "🧀"],
    ["Mercearia", "🥫"], ["Bebidas", "🥤"], ["Congelados", "🧊"], ["Limpeza", "🧽"], ["Higiene", "🧴"],
    ["Bebê", "👶"], ["Pet", "🐾"], ["Festa e descartáveis", "🎉"], ["Decoração", "🎈"], ["Outros", "📦"],
  ];
  const PALAVRAS_SECAO = {
    "Hortifrúti": "alface tomate cebola alho batata cenoura banana maca laranja limao mamao abacaxi melancia uva morango manga pera abobrinha berinjela brocolis couve repolho pepino pimentao cheiro verde salsinha cebolinha coentro rucula agriao mandioca aipim inhame chuchu beterraba abacate kiwi melao fruta verdura legume hortela ovo ovos",
    "Padaria": "pao paes bisnaguinha torrada bolo rosca croissant baguete sonho broa",
    "Açougue e peixaria": "carne frango peixe file linguica bacon costela picanha alcatra patinho acem musculo moida bife coxa sobrecoxa asa salmao tilapia camarao peito hamburguer calabresa pernil lombo",
    "Frios e laticínios": "leite queijo presunto mortadela peito de peru iogurte manteiga margarina requeijao creme de leite nata ricota mussarela muçarela parmesao salame coalhada",
    "Mercearia": "arroz feijao macarrao massa farinha acucar sal cafe oleo azeite vinagre molho extrato milho ervilha atum sardinha biscoito bolacha cereal aveia granola chocolate achocolatado gelatina fermento tempero maionese ketchup mostarda pipoca amendoim castanha mel geleia leite condensado farofa fuba polvilho tapioca lentilha grao",
    "Bebidas": "agua refrigerante suco cerveja vinho cha energetico isotonico coca guarana espumante whisky vodka cachaca",
    "Congelados": "sorvete pizza congelada lasanha nuggets polpa batata frita gelo empanado",
    "Limpeza": "detergente sabao amaciante agua sanitaria desinfetante esponja vassoura rodo pano limpador alcool saco de lixo lixo multiuso lustra moveis cloro tira manchas palha de aco luva",
    "Higiene": "papel higienico sabonete shampoo xampu condicionador pasta de dente creme dental escova fio dental desodorante absorvente cotonete algodao barbeador lamina hidratante protetor",
    "Bebê": "fralda fraldas lenco umedecido pomada mamadeira chupeta papinha formula",
    "Pet": "racao petisco areia sache antipulgas",
  };
  const IDX_SECAO = (() => {
    const m = new Map();
    Object.entries(PALAVRAS_SECAO).forEach(([sec, txt]) => {
      // termos de duas palavras ("papel higienico") primeiro, depois as palavras soltas
      const termos = txt.match(/(papel higienico|pasta de dente|creme dental|fio dental|creme de leite|leite condensado|peito de peru|agua sanitaria|saco de lixo|lustra moveis|tira manchas|palha de aco|lenco umedecido|batata frita|cheiro verde|\S+)/g);
      termos.forEach(t => { if (!m.has(t)) m.set(t, sec); });
    });
    return m;
  })();
  const raiz = w => w.length > 4 && /[rzs]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
  /** Seção do mercado: a escolha que a pessoa já fez para esse item, ou pelo nome. */
  function secaoDe(nome, memoria) {
    const n = norm(nome);
    if (memoria && memoria[n] && memoria[n].secao) return memoria[n].secao;
    for (const [termo, sec] of IDX_SECAO) if (termo.includes(" ") && n.includes(termo)) return sec;
    const ws = n.split(/[^a-z0-9]+/).filter(Boolean);
    for (const w of ws) { if (IDX_SECAO.has(w)) return IDX_SECAO.get(w); const r = raiz(w); if (IDX_SECAO.has(r)) return IDX_SECAO.get(r); }
    return "Outros";
  }
  /** Itens que a pessoa mais compra e que não estão na lista agora. */
  function frequentes(memoria, listaAtual, limite = 8) {
    const ja = new Set((listaAtual || []).map(i => norm(i.nome)));
    return Object.entries(memoria || {}).filter(([k, v]) => v.vezes > 0 && !ja.has(k))
      .sort((a, b) => b[1].vezes - a[1].vezes || (b[1].ultima || "").localeCompare(a[1].ultima || "") || a[1].nome.localeCompare(b[1].nome))
      .slice(0, limite).map(([, v]) => v);
  }
  /** Ao terminar a compra: os comprados contam no histórico e saem da lista. */
  function fecharCompra(itens, memoria, hoje) {
    const mem = JSON.parse(JSON.stringify(memoria || {}));
    const comprados = itens.filter(i => i.comprado);
    comprados.forEach(i => { const k = norm(i.nome); const r = mem[k] || { nome: i.nome, secao: i.secao, vezes: 0 };
      r.vezes++; r.ultima = hoje; r.secao = i.secao; r.nome = i.nome; mem[k] = r; });
    return { restantes: itens.filter(i => !i.comprado), memoria: mem, fechados: comprados.length };
  }

  // ---------- 3. Manutenção da casa ----------
  const URGENCIAS = [["urgente", "Urgente", "🔴"], ["mes", "Este mês", "🟠"], ["espera", "Pode esperar", "🟢"]];
  const PRIORIDADES = [["alta", "Alta"], ["media", "Média"], ["baixa", "Baixa"]];
  const STATUS_MAN = [["pendente", "Pendente"], ["andamento", "Em andamento"], ["concluido", "Concluído"]];
  const TIPOS_MAN = [["problema", "Problema", "⚠️"], ["reparo", "Reparo", "🔧"], ["melhoria", "Melhoria", "✨"]];
  const ordU = { urgente: 0, mes: 1, espera: 2 }, ordP = { alta: 0, media: 1, baixa: 2 };
  const ordemManutencao = (a, b) => (ordU[a.urgencia] ?? 1) - (ordU[b.urgencia] ?? 1) || (ordP[a.prioridade] ?? 1) - (ordP[b.prioridade] ?? 1)
    || (Number(a.custo) || 0) - (Number(b.custo) || 0) || String(a.criadoEm || "").localeCompare(String(b.criadoEm || ""));
  /**
   * Orçamento do mês (valores em centavos). Desconta o que já foi gasto no mês e o que está em andamento;
   * os pendentes entram na ordem urgência → prioridade → custo, enquanto couberem.
   */
  function planoOrcamento(itens, orcamento, hoje) {
    const mes = hoje.slice(0, 7);
    const custo = i => Math.max(0, Number(i.custoReal ?? i.custo) || 0);
    const gasto = itens.filter(i => i.status === "concluido" && String(i.concluidoEm || "").startsWith(mes)).reduce((s, i) => s + custo(i), 0);
    const andamento = itens.filter(i => i.status === "andamento").reduce((s, i) => s + custo(i), 0);
    const pend = itens.filter(i => i.status === "pendente").sort(ordemManutencao);
    const temOrc = Number(orcamento) > 0;
    const disponivel = temOrc ? Number(orcamento) - gasto - andamento : null;
    let resto = disponivel; const cabe = [], aguarda = [];
    pend.forEach(i => {
      if (!temOrc) return;
      const c = custo(i);
      if (c <= resto) { cabe.push(i.id); resto -= c; } else aguarda.push(i.id);
    });
    return { gasto, andamento, disponivel, sobra: temOrc ? resto : null, cabe, aguarda, ordem: pend.map(i => i.id),
      totalPendente: pend.reduce((s, i) => s + custo(i), 0) };
  }

  // ---------- 4. Tarefas ----------
  const REPETIR = [["nao", "Não"], ["diaria", "Diária"], ["semanal", "Semanal"], ["mensal", "Mensal"]];
  const recorrente = t => !!t.repetir && t.repetir !== "nao";
  function inicioPeriodo(repetir, hoje) {
    if (repetir === "diaria") return hoje;
    if (repetir === "semanal") return inicioSemana(hoje);
    if (repetir === "mensal") return hoje.slice(0, 8) + "01";
    return null;
  }
  /** Tarefa recorrente volta a ficar por fazer quando começa um novo dia, semana ou mês. */
  function tarefaFeita(t, hoje) {
    if (!recorrente(t)) return !!t.feita;
    return !!t.feitaEm && t.feitaEm >= inicioPeriodo(t.repetir, hoje);
  }
  const tarefaAtrasada = (t, hoje) => !recorrente(t) && !t.feita && !!t.prazo && t.prazo < hoje;
  /** Datas em que a tarefa aparece na agenda, entre de e ate (inclusive). Diárias não entram, para não lotar. */
  function ocorrenciasTarefa(t, de, ate) {
    if (!t.prazo) return [];
    if (!recorrente(t)) return t.prazo >= de && t.prazo <= ate ? [t.prazo] : [];
    if (t.repetir === "diaria") return [];
    const out = []; let d = t.prazo;
    if (t.repetir === "semanal") {
      if (d < de) d = somaDias(d, Math.ceil((dataDe(de) - dataDe(d)) / 864e5 / 7) * 7);
      for (; d <= ate; d = somaDias(d, 7)) out.push(d);
    } else {
      const dia = +t.prazo.slice(8, 10);
      let [y, m] = de.slice(0, 7).split("-").map(Number);
      for (let k = 0; k < 14; k++) {
        const ult = new Date(y, m, 0).getDate();
        const s = y + "-" + pad(m) + "-" + pad(Math.min(dia, ult));
        if (s > ate) break;
        if (s >= de && s >= t.prazo) out.push(s);
        m++; if (m > 12) { m = 1; y++; }
      }
    }
    return out;
  }
  function resumoGrupo(tarefas, hoje) {
    const feitas = tarefas.filter(t => tarefaFeita(t, hoje)).length;
    return { feitas, total: tarefas.length, completo: tarefas.length > 0 && feitas === tarefas.length };
  }

  // ---------- 5. Agenda ----------
  /** Semanas do mês (domingo a sábado), cada uma com 7 datas "AAAA-MM-DD". */
  function semanasDoMes(ano, mes) {
    const primeiro = ano + "-" + pad(mes) + "-01";
    let d = inicioSemana(primeiro); const semanas = [];
    do { const s = []; for (let i = 0; i < 7; i++) { s.push(d); d = somaDias(d, 1); } semanas.push(s); }
    while (d.slice(0, 7) === primeiro.slice(0, 7));
    return semanas;
  }
  /** Coloca lado a lado os compromissos que se sobrepõem no mesmo dia. */
  function lado(itens) {
    const ev = itens.map(i => ({ ...i, ini: minutos(i.inicio), fimM: Math.max(minutos(i.fim) ?? 0, (minutos(i.inicio) ?? 0) + 30) }))
      .sort((a, b) => a.ini - b.ini || b.fimM - a.fimM);
    const out = []; let grupo = [], fimGrupo = -1;
    const fechar = () => { const n = Math.max(...grupo.map(g => g.col)) + 1; grupo.forEach(g => { g.cols = n; out.push(g); }); grupo = []; };
    ev.forEach(e => {
      if (grupo.length && e.ini >= fimGrupo) fechar();
      const usadas = new Set(grupo.filter(g => g.fimM > e.ini).map(g => g.col));
      let c = 0; while (usadas.has(c)) c++;
      e.col = c; grupo.push(e); fimGrupo = Math.max(fimGrupo, e.fimM);
    });
    if (grupo.length) fechar();
    return out;
  }
  /** Junta na agenda: compromissos, viagens, prazos de tarefas, manutenção agendada e festas. */
  function itensAgenda(f, de, ate) {
    const out = [];
    (f.compromissos || []).forEach(c => { if (c.data >= de && c.data <= ate) out.push({ ...c, origem: "agenda" }); });
    (f.viagens || []).forEach(v => {
      if (!v.inicio) return; const fim = v.fim || v.inicio;
      for (let d = v.inicio > de ? v.inicio : de; d <= ate && d <= fim; d = somaDias(d, 1))
        out.push({ id: "v-" + v.id + "-" + d, ref: v.id, titulo: "✈️ " + v.nome, data: d, diaInteiro: true, origem: "viagem", pessoas: v.pessoas || [] });
    });
    (f.tarefas || []).forEach(t => ocorrenciasTarefa(t, de, ate).forEach(d =>
      out.push({ id: "t-" + t.id + "-" + d, ref: t.id, titulo: "☑️ " + t.titulo, data: d, diaInteiro: true, origem: "tarefa", pessoas: t.responsavel ? [t.responsavel] : [] })));
    (f.manutencao || []).forEach(m => { if (m.agendadoPara && m.status !== "concluido" && m.agendadoPara >= de && m.agendadoPara <= ate)
      out.push({ id: "m-" + m.id, ref: m.id, titulo: "🔧 " + m.titulo, data: m.agendadoPara, inicio: m.agendadoHora || "", fim: "", diaInteiro: !m.agendadoHora, origem: "manutencao", pessoas: [] }); });
    (f.festas || []).forEach(e => { if (e.data && e.data >= de && e.data <= ate)
      out.push({ id: "f-" + e.id, ref: e.id, titulo: "🎉 " + e.nome, data: e.data, inicio: e.horario || "", fim: "", diaInteiro: !e.horario, local: e.local, origem: "festa", pessoas: [] }); });
    return out.sort((a, b) => a.data.localeCompare(b.data) || (b.diaInteiro ? 1 : 0) - (a.diaInteiro ? 1 : 0) || (minutos(a.inicio) ?? 0) - (minutos(b.inicio) ?? 0));
  }

  // ---------- 6. Convidados ----------
  const CATEGORIAS_CONVIDADO = [["familia", "Família", "👨‍👩‍👧"], ["amigos", "Amigos", "🥂"], ["trabalho", "Trabalho", "💼"], ["escola", "Escola", "🎒"], ["vizinhos", "Vizinhos", "🏘️"]];
  const FAIXAS = [["bebe", "Bebê", 0, 2], ["crianca", "Criança", 3, 12], ["adolescente", "Adolescente", 13, 17], ["adulto", "Adulto", 18, 200]];
  const PRESENCA = [["sem", "Sem resposta"], ["sim", "Confirmado"], ["nao", "Não vai"]];
  function idadeEm(nascimento, ref) {
    if (!nascimento || !ref) return null;
    const [y, m, d] = nascimento.split("-").map(Number), [ry, rm, rd] = ref.split("-").map(Number);
    let i = ry - y; if (rm < m || (rm === m && rd < d)) i--;
    return i >= 0 ? i : null;
  }
  const faixaDaIdade = i => (FAIXAS.find(f => i >= f[2] && i <= f[3]) || FAIXAS[3])[0];
  /** Idade no dia do evento: pela data de nascimento (se tiver) ou pela idade digitada. */
  function idadeConvidado(g, dataEvento) {
    if (g.nascimento) return idadeEm(g.nascimento, dataEvento || ymdDe(new Date()));
    return g.idade === "" || g.idade == null || isNaN(+g.idade) ? null : +g.idade;
  }
  function faixaConvidado(g, dataEvento) {
    const i = idadeConvidado(g, dataEvento);
    if (i != null) return faixaDaIdade(i);
    return g.crianca ? "crianca" : "adulto";
  }
  const ehCrianca = faixa => faixa === "bebe" || faixa === "crianca";
  /** Cobrança do buffet: isento até X anos, meia até Y anos, inteira depois. Acompanhantes contam como inteira. */
  function cobrancaConvidado(g, regras, dataEvento) {
    const i = idadeConvidado(g, dataEvento);
    if (!regras || (regras.isentoAte == null && regras.meiaAte == null)) return "inteira";
    if (i == null) return g.crianca ? "semIdade" : "inteira";
    if (regras.isentoAte != null && regras.isentoAte !== "" && i <= +regras.isentoAte) return "isento";
    if (regras.meiaAte != null && regras.meiaAte !== "" && i <= +regras.meiaAte) return "meia";
    return "inteira";
  }
  const pessoasDo = g => 1 + Math.max(0, +g.acompanhantes || 0);
  function resumoConvidados(evento) {
    const gs = evento.convidados || [], data = evento.data;
    const r = { convites: gs.length, pessoas: 0, confirmados: 0, naoVao: 0, semResposta: 0, faltaEnviar: 0,
      adultosConf: 0, criancasConf: 0, adultos: 0, criancas: 0, porCategoria: {}, porFaixa: { bebe: 0, crianca: 0, adolescente: 0, adulto: 0 },
      cobranca: { isento: 0, meia: 0, inteira: 0, semIdade: 0 } };
    gs.forEach(g => {
      const n = pessoasDo(g), fx = faixaConvidado(g, data), cri = ehCrianca(fx);
      r.pessoas += n; r.porCategoria[g.categoria] = (r.porCategoria[g.categoria] || 0) + 1;
      if (!g.enviado) r.faltaEnviar++;
      if (cri) { r.criancas++; r.adultos += n - 1; } else r.adultos += n;
      if (g.presenca === "sim") {
        r.confirmados += n; r.porFaixa[fx]++; r.porFaixa.adulto += n - 1;
        if (cri) { r.criancasConf++; r.adultosConf += n - 1; } else r.adultosConf += n;
        r.cobranca[cobrancaConvidado(g, evento.regras, data)]++; r.cobranca.inteira += n - 1;
      } else if (g.presenca === "nao") r.naoVao += n;
      else r.semResposta += n;
    });
    return r;
  }
  function filtrarConvidados(gs, filtro, categoria, busca) {
    const q = norm(busca);
    return gs.filter(g => (!categoria || categoria === "todas" || g.categoria === categoria)
      && (filtro === "faltaEnviar" ? !g.enviado : filtro === "semResposta" ? (g.presenca || "sem") === "sem" : filtro === "confirmados" ? g.presenca === "sim" : true)
      && (!q || norm(g.nome).includes(q)));
  }

  // ---------- 6. Convite ----------
  const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const dataPorExtenso = s => { if (!s) return ""; const d = dataDe(s); return `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
  const horaTxt = h => !h ? "" : h.endsWith(":00") ? (+h.slice(0, 2)) + "h" : (+h.slice(0, 2)) + "h" + h.slice(3);
  const MODELOS_CONVITE = [
    ["festa", "Festa", "🎉 Você está convidado(a)!\n\n{nome}\n\n📅 {data}\n🕒 {hora}\n📍 {local}\n\nConfirme sua presença, por favor. Esperamos você!"],
    ["infantil", "Aniversário infantil", "🎈 Oba, tem festa!\n\nVenha comemorar com a gente: {nome}\n\n📅 {data}\n🕒 {hora}\n📍 {local}\n\nConfirme a presença até alguns dias antes. 🎂"],
    ["cha", "Chá", "💛 Com muito carinho, convidamos você para o {nome}\n\n📅 {data}\n🕒 {hora}\n📍 {local}\n\nSua presença vai deixar esse dia ainda mais especial."],
    ["simples", "Simples", "Oi! Convite: {nome}, {data}, às {hora}, em {local}. Confirma pra gente?"],
  ];
  function textoConvite(evento, modeloId) {
    const m = (MODELOS_CONVITE.find(x => x[0] === modeloId) || MODELOS_CONVITE[0])[2];
    return m.replace("{nome}", evento.nome || "nossa festa").replace("{data}", dataPorExtenso(evento.data) || "data a definir")
      .replace("{hora}", horaTxt(evento.horario) || "horário a definir").replace("{local}", evento.local || "local a definir");
  }

  // ---------- 7. Compras para eventos ----------
  // por: "adulto" | "crianca" | "pessoa" | "fixo" | "salao" (pequeno, médio, grande) — f = fator
  const TEMAS_EVENTO = [
    ["salgados", "Salgados", "🥟"], ["doces", "Docinhos", "🍬"], ["bolo", "Bolo", "🎂"], ["bebidas", "Bebidas", "🥤"],
    ["alcool", "Bebida alcoólica", "🍺"], ["churrasco", "Churrasco", "🍖"], ["descartaveis", "Descartáveis", "🥤"],
    ["decoracao", "Decoração", "🎈"], ["lembrancinhas", "Lembrancinhas", "🎁"], ["brincadeiras", "Brincadeiras", "🎲"],
  ];
  const ITENS_TEMA = {
    salgados: [["Salgados (unidades)", "Festa e descartáveis", "un", { adulto: 12, crianca: 6 }]],
    doces: [["Docinhos (unidades)", "Festa e descartáveis", "un", { adulto: 4, crianca: 6 }], ["Forminhas para doces", "Festa e descartáveis", "un", { adulto: 4, crianca: 6 }]],
    bolo: [["Bolo (kg)", "Padaria", "kg", { adulto: 0.1, crianca: 0.08 }, 0.5], ["Velas", "Festa e descartáveis", "un", { fixo: 1 }]],
    bebidas: [["Refrigerante (litros)", "Bebidas", "L", { adulto: 0.6, crianca: 0.5 }], ["Suco (litros)", "Bebidas", "L", { crianca: 0.3, adulto: 0.1 }], ["Água (litros)", "Bebidas", "L", { pessoa: 0.4 }], ["Gelo (sacos de 5 kg)", "Congelados", "un", { pessoa: 0.1 }]],
    alcool: [["Cerveja (latas)", "Bebidas", "un", { adulto: 4 }]],
    churrasco: [["Carne (kg)", "Açougue e peixaria", "kg", { adulto: 0.4, crianca: 0.2 }, 0.5], ["Linguiça (kg)", "Açougue e peixaria", "kg", { adulto: 0.1, crianca: 0.05 }, 0.5], ["Pão de alho", "Padaria", "un", { pessoa: 1 }], ["Carvão (sacos de 5 kg)", "Outros", "un", { pessoa: 0.1 }], ["Farofa pronta (pacotes)", "Mercearia", "un", { pessoa: 0.1 }], ["Sal grosso (kg)", "Mercearia", "kg", { fixo: 1 }]],
    descartaveis: [["Copos descartáveis", "Festa e descartáveis", "un", { pessoa: 3 }], ["Pratinhos", "Festa e descartáveis", "un", { pessoa: 2 }], ["Garfinhos", "Festa e descartáveis", "un", { pessoa: 2 }], ["Guardanapos", "Festa e descartáveis", "un", { pessoa: 4 }], ["Sacos de lixo", "Limpeza", "un", { salao: [3, 5, 8] }]],
    decoracao: [["Balões", "Decoração", "un", { salao: [50, 100, 200] }], ["Toalhas de mesa", "Decoração", "un", { salao: [3, 6, 12] }], ["Painel ou fundo para fotos", "Decoração", "un", { fixo: 1 }], ["Enfeites de mesa", "Decoração", "un", { salao: [3, 6, 12] }], ["Fita adesiva e barbante", "Decoração", "un", { fixo: 1 }]],
    lembrancinhas: [["Lembrancinhas", "Festa e descartáveis", "un", { pessoa: 1 }], ["Saquinhos para lembrancinha", "Festa e descartáveis", "un", { pessoa: 1 }]],
    brincadeiras: [["Prêmios para as brincadeiras", "Festa e descartáveis", "un", { fixo: 5 }], ["Papel e canetas", "Outros", "un", { fixo: 1 }]],
  };
  const TIPOS_EVENTO = [
    ["aniversario-crianca", "Aniversário de criança", "🧒", ["salgados", "doces", "bolo", "bebidas", "descartaveis", "decoracao", "lembrancinhas"],
      [["Vela com o número da idade", "Festa e descartáveis", "un", { fixo: 1 }], ["Chapeuzinhos", "Festa e descartáveis", "un", { crianca: 1 }], ["Língua de sogra", "Festa e descartáveis", "un", { crianca: 1 }]]],
    ["aniversario-adulto", "Aniversário de adulto", "🥳", ["salgados", "doces", "bolo", "bebidas", "alcool", "descartaveis", "decoracao"],
      [["Vela com o número da idade", "Festa e descartáveis", "un", { fixo: 1 }]]],
    ["cha-bebe", "Chá de bebê", "🍼", ["salgados", "doces", "bolo", "bebidas", "descartaveis", "decoracao", "lembrancinhas", "brincadeiras"],
      [["Lista de presentes ou fraldas (para os convidados)", "Outros", "un", { fixo: 1 }]]],
    ["cha-revelacao", "Chá revelação", "🎀", ["salgados", "doces", "bolo", "bebidas", "descartaveis", "decoracao"],
      [["Balão, fumaça ou bolo da revelação", "Decoração", "un", { fixo: 1 }], ["Plaquinhas \"menino ou menina\"", "Decoração", "un", { pessoa: 1 }]]],
    ["cha-panela", "Chá de panela", "🍳", ["salgados", "doces", "bebidas", "descartaveis", "decoracao", "brincadeiras"],
      [["Lista de presentes para a cozinha", "Outros", "un", { fixo: 1 }]]],
    ["churrasco", "Churrasco", "🍖", ["churrasco", "bebidas", "alcool", "descartaveis"], []],
    ["outro", "Outro", "🎉", ["salgados", "bebidas", "descartaveis"], []],
  ];
  const SALOES = [["pequeno", "Pequeno", "até 30 pessoas"], ["medio", "Médio", "30 a 80"], ["grande", "Grande", "mais de 80"]];
  /** Quantidade pela regra e pelo número de pessoas. Arredonda para cima (no passo do item, ex.: 0,5 kg). */
  function qtdRegraEvento(regra, adultos, criancas, salao) {
    const r = regra.por || {}; const pessoas = adultos + criancas;
    let q = 0;
    if (r.fixo) q += r.fixo;
    if (r.adulto) q += r.adulto * adultos;
    if (r.crianca) q += r.crianca * criancas;
    if (r.pessoa) q += r.pessoa * pessoas;
    if (r.salao) q += r.salao[{ pequeno: 0, medio: 1, grande: 2 }[salao] ?? 1];
    const passo = regra.passo || 1;
    return q > 0 ? Math.max(passo, Math.ceil(q / passo - 1e-9) * passo) : 0;
  }
  function gerarListaEvento(o, historicoManual) {
    const tipo = TIPOS_EVENTO.find(t => t[0] === o.tipo) || TIPOS_EVENTO[TIPOS_EVENTO.length - 1];
    const out = new Map();
    const put = ([nome, secao, unidade, por, passo], origem) => {
      const k = norm(nome); if (out.has(k)) return;
      const regra = { por, passo: passo || (unidade === "kg" || unidade === "L" ? 0.5 : 1) };
      const qtd = qtdRegraEvento(regra, o.adultos, o.criancas, o.salao);
      if (qtd <= 0) return;
      out.set(k, { nome, secao, unidade, qtd, regra, comprado: false, origem });
    };
    (o.temas || []).forEach(t => (ITENS_TEMA[t] || []).forEach(i => put(i, "tema:" + t)));
    tipo[4].forEach(i => put(i, "tipo"));
    (historicoManual || []).forEach(h => { const k = norm(h.nome); if (!out.has(k)) out.set(k, { nome: h.nome, secao: h.secao || "Outros", unidade: "un", qtd: h.qtd || 1, regra: null, comprado: false, origem: "historico" }); });
    return [...out.values()];
  }
  /** Novo número de convidados: recalcula só os itens que vieram de uma regra e que a pessoa não mudou à mão. */
  function recalcularListaEvento(itens, adultos, criancas, salao) {
    return itens.map(i => i.regra && !i.manual ? { ...i, qtd: Math.max(i.regra.passo || 1, qtdRegraEvento(i.regra, adultos, criancas, salao)) } : i);
  }
  const fmtQtd = n => String(Math.round(n * 100) / 100).replace(".", ",");

  const AL = {
    norm, somaDias, diaSemana, inicioSemana, minutos, ymdDe, partesDoTexto,
    SECOES, secaoDe, frequentes, fecharCompra,
    URGENCIAS, PRIORIDADES, STATUS_MAN, TIPOS_MAN, ordemManutencao, planoOrcamento,
    REPETIR, recorrente, inicioPeriodo, tarefaFeita, tarefaAtrasada, ocorrenciasTarefa, resumoGrupo,
    semanasDoMes, lado, itensAgenda,
    CATEGORIAS_CONVIDADO, FAIXAS, PRESENCA, idadeEm, faixaDaIdade, idadeConvidado, faixaConvidado, ehCrianca, cobrancaConvidado, pessoasDo, resumoConvidados, filtrarConvidados,
    MODELOS_CONVITE, textoConvite, dataPorExtenso, horaTxt, MESES, SEMANA,
    TEMAS_EVENTO, TIPOS_EVENTO, SALOES, qtdRegraEvento, gerarListaEvento, recalcularListaEvento, fmtQtd,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = AL; else root.AL = AL;
})(typeof window !== "undefined" ? window : globalThis);
