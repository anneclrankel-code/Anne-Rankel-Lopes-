// AllSet · módulos 6 e 7: Convidados (lista, RSVP, idade e buffet, convite) e Compras para eventos (lista sugerida).
// Os dois usam a mesma coleção "festas": cada festa guarda seus convidados e sua lista de compras.
(function () {
  const festas = () => lista("festas").sort((a, b) => (a.data || "9").localeCompare(b.data || "9"));
  const festa = id => pegar("festas", id);
  const TIPO = Object.fromEntries(AL.TIPOS_EVENTO.map(t => [t[0], t]));
  const CAT = Object.fromEntries(AL.CATEGORIAS_CONVIDADO.map(c => [c[0], c]));
  const FX = Object.fromEntries(AL.FAIXAS.map(f => [f[0], f]));
  const S = { evento: null, filtro: "todos", cat: "todas", busca: "", txt: "", eform: null, gform: null, convite: null, aba: "convidados" };
  const C = { evento: null, wiz: null, txt: "" }; // compras da festa
  const inteiroOuNulo = v => v === "" || v == null || isNaN(+v) ? null : Math.max(0, Math.round(+v));

  /* ---------- festa: cadastro (compartilhado pelos dois módulos) ---------- */
  function novaFesta(e) {
    e = e || {};
    return { id: e.id || null, nome: e.nome || "", tipo: e.tipo || "aniversario-crianca", data: e.data || "", horario: e.horario || "", local: e.local || "",
      isentoAte: e.regras && e.regras.isentoAte != null ? e.regras.isentoAte : "", meiaAte: e.regras && e.regras.meiaAte != null ? e.regras.meiaAte : "" };
  }
  function festaFormView(f, prefixo) {
    let h = `<header class="hdr"><div class="t"><h2>${f.id ? "Editar festa" : "Nova festa"}</h2></div><button class="x" data-act="${prefixo}:cancelarFesta">Cancelar</button></header>
      <form id="eForm" autocomplete="off" class="wiz">
      <label>Nome da festa<input name="nome" value="${esc(f.nome)}" placeholder="Ex.: Aniversário de 7 anos do Davi" maxlength="80"></label>
      <p class="lbl">Tipo de evento</p>${chipsHTML(prefixo + ":fTipo", AL.TIPOS_EVENTO.map(([id, n, ic]) => [id, n, ic]), f.tipo)}
      <div class="duas" style="margin-top:18px"><label>Data<input type="date" name="data" value="${esc(f.data)}"></label><label>Horário<input type="time" name="horario" value="${esc(f.horario)}"></label></div>
      <label>Local<input name="local" value="${esc(f.local)}" placeholder="Ex.: Salão do prédio" maxlength="80"></label>
      <p class="lbl">Regras do buffet <span>(opcional)</span></p>
      <div class="duas"><label>Não paga até<input name="isentoAte" type="number" min="0" max="20" inputmode="numeric" value="${esc(f.isentoAte)}" placeholder="anos"></label>
        <label>Paga meia até<input name="meiaAte" type="number" min="0" max="25" inputmode="numeric" value="${esc(f.meiaAte)}" placeholder="anos"></label></div>
      <p class="hint" style="margin-top:-6px">A idade conta no dia da festa. Ex.: não paga até 5 anos, meia até 10, inteira depois.</p>
      <button type="submit" class="primary">${f.id ? "Salvar" : "Criar festa"}</button></form>`;
    if (f.id) h += `<button class="danger" data-act="${prefixo}:excluirFesta">Excluir festa</button>`;
    return h;
  }
  function lerFesta(f) {
    const fm = document.getElementById("eForm"); if (!fm) return;
    ["nome", "data", "horario", "local", "isentoAte", "meiaAte"].forEach(k => { f[k] = fm.elements[k].value; });
  }
  function salvarFesta(f) {
    const nome = f.nome.trim();
    if (!nome) { toast("Dê um nome para a festa."); return null; }
    const e = f.id ? festa(f.id) : { id: uid(), convidados: [], compras: [], criadoEm: new Date().toISOString() };
    Object.assign(e, { nome: nome.slice(0, 80), tipo: f.tipo, data: f.data, horario: f.horario, local: f.local.trim().slice(0, 80),
      regras: { isentoAte: inteiroOuNulo(f.isentoAte), meiaAte: inteiroOuNulo(f.meiaAte) } });
    gravar("festas", e); toast(f.id ? "Festa salva" : "Festa criada");
    return e;
  }
  function acoesFesta(prefixo, getForm, setForm, aoSalvar) {
    return {
      novaFesta() { setForm(novaFesta(null)); render(); window.scrollTo(0, 0); },
      editarFesta(el) { setForm(novaFesta(festa(el.dataset.id))); render(); window.scrollTo(0, 0); },
      cancelarFesta() { setForm(null); render(); },
      fTipo(el) { const f = getForm(); lerFesta(f); f.tipo = el.dataset.id; render(); },
      excluirFesta() { const e = festa(getForm().id); if (!e) return;
        state.confirm = { titulo: "Excluir a festa?", msg: `${e.nome}: os convidados e a lista de compras dela serão apagados.`, ok: "Excluir",
          fn: () => { remover("festas", e.id); setForm(null); S.evento = null; C.evento = null; toast("Festa excluída"); } }; render(); },
      submitFesta() { const f = getForm(); lerFesta(f); const e = salvarFesta(f); if (!e) return; setForm(null); aoSalvar(e); render(); window.scrollTo(0, 0); },
    };
  }
  function listaFestas(prefixo, titulo, sub, linhaExtra) {
    const fs = festas(), h0 = hoje();
    let h = cabecalho(titulo, sub) + bannerHTML();
    if (!state.readonly) h += `<button class="primary" data-act="${prefixo}:novaFesta" style="margin:4px 0 18px">＋ Nova festa</button>`;
    if (!fs.length) return h + vazio("🎉", "Nenhuma festa ainda", "Crie a festa uma vez: os convidados e as compras ficam juntos nela.");
    const prox = fs.filter(e => !e.data || e.data >= h0), pass = fs.filter(e => e.data && e.data < h0).reverse();
    const card = e => `<button class="card festa" data-act="${prefixo}:abrirFesta" data-id="${e.id}"><span class="mod-ic">${(TIPO[e.tipo] || TIPO.outro)[2]}</span>
      <span class="f-tt"><b>${esc(e.nome)}</b><small>${e.data ? esc(dataCurta(e.data)) : "Sem data"}${e.horario ? " · " + AL.horaTxt(e.horario) : ""}${e.local ? " · " + esc(e.local) : ""}</small><small>${linhaExtra(e)}</small></span><span class="go-i">›</span></button>`;
    if (prox.length) h += `<h3 class="sec-t">Próximas</h3>` + prox.map(card).join("");
    if (pass.length) h += `<h3 class="sec-t">Já aconteceram</h3>` + pass.map(card).join("");
    return h;
  }

  /* ============ Convidados ============ */
  function faixaTxt(g, data) {
    const i = AL.idadeConvidado(g, data), fx = AL.faixaConvidado(g, data);
    return i != null ? `${FX[fx][1]}, ${i} ${i === 1 ? "ano" : "anos"}` : g.crianca ? "Criança" : "";
  }
  function linhaConvidado(g, e) {
    const pres = g.presenca || "sem";
    const cob = e.regras && (e.regras.isentoAte != null || e.regras.meiaAte != null) ? AL.cobrancaConvidado(g, e.regras, e.data) : null;
    const cobTxt = { isento: "não paga", meia: "meia", semIdade: "sem idade" }[cob];
    const meta = [CAT[g.categoria] ? CAT[g.categoria][2] + " " + CAT[g.categoria][1] : "", faixaTxt(g, e.data), +g.acompanhantes ? `+${g.acompanhantes} ${+g.acompanhantes === 1 ? "acompanhante" : "acompanhantes"}` : "", cobTxt ? "buffet: " + cobTxt : ""].filter(Boolean).join(" · ");
    const ro = state.readonly ? "disabled" : "";
    return `<div class="it conv">
      <span class="nm" data-act="convidados:editarConv" data-id="${g.id}">${esc(g.nome)}<small class="dono">${meta}</small></span>
      <div class="rsvp">
        <button class="mk ${g.enviado ? "on" : ""}" data-act="convidados:marca" data-k="enviado" data-id="${g.id}" title="Convite enviado" aria-pressed="${!!g.enviado}" ${ro}>📤</button>
        <button class="mk ${g.recebido ? "on" : ""}" data-act="convidados:marca" data-k="recebido" data-id="${g.id}" title="Convite recebido" aria-pressed="${!!g.recebido}" ${ro}>📬</button>
        <button class="pres pres-${pres}" data-act="convidados:presenca" data-id="${g.id}" title="Presença: toque para mudar" ${ro}>${pres === "sim" ? "✓ Vai" : pres === "nao" ? "✗ Não vai" : "? Sem resposta"}</button>
      </div></div>`;
  }

  function eventoView(e) {
    const r = AL.resumoConvidados(e); const gs = e.convidados || [];
    const sub = [e.data ? dataCurta(e.data) : "", e.horario ? AL.horaTxt(e.horario) : "", e.local].filter(Boolean).map(esc).join(" · ");
    let h = cabecalho(esc(e.nome), sub || "Convidados", state.readonly ? "" : `<button class="x" data-act="convidados:editarFesta" data-id="${e.id}">Editar</button>`, "convidados:voltar") + bannerHTML();
    h += `<div class="card resumo-conv"><div class="nums">
        <div><b>${r.confirmados}</b><small>confirmados</small></div><div><b>${r.semResposta}</b><small>sem resposta</small></div>
        <div><b>${r.naoVao}</b><small>não vão</small></div><div><b>${r.pessoas}</b><small>pessoas no total</small></div></div>
      <p class="hint">${r.convites} ${r.convites === 1 ? "convite" : "convites"} · confirmados: ${r.adultosConf} ${r.adultosConf === 1 ? "adulto" : "adultos"} e ${r.criancasConf} ${r.criancasConf === 1 ? "criança" : "crianças"}${r.faltaEnviar ? ` · <b>${r.faltaEnviar} sem convite enviado</b>` : ""}</p>
      ${e.regras && (e.regras.isentoAte != null || e.regras.meiaAte != null) ? `<p class="hint">🍽️ Buffet (confirmados): ${r.cobranca.inteira} inteira · ${r.cobranca.meia} meia · ${r.cobranca.isento} não pagam${r.cobranca.semIdade ? ` · ${r.cobranca.semIdade} criança(s) sem idade` : ""}</p>` : ""}
      <p class="hint">Faixas (confirmados): ${AL.FAIXAS.map(([id, n]) => `${n} ${r.porFaixa[id]}`).join(" · ")}</p>
      <div class="acoes-conv"><button class="btn2" data-act="convidados:convite">💌 Convite</button><button class="btn2" data-act="convidados:irCompras">🛍️ Compras da festa</button></div></div>`;
    if (!state.readonly) h += `<form class="add" id="gAddF" autocomplete="off"><input id="gAdd" data-foco value="${esc(S.txt)}" placeholder="＋ Nome do convidado" aria-label="Nome do convidado">
      <button type="submit" class="go" aria-label="Adicionar">＋</button></form><p class="hint">Vários de uma vez: separe por vírgula. Toque no nome para pôr idade, categoria e acompanhantes.</p>`;
    if (!gs.length) return h + vazio("👥", "Nenhum convidado ainda", "Adicione os nomes. Depois marque quem já recebeu o convite e quem confirmou.");
    h += `<div class="chips rolar">${[["todas", "Todos", "", gs.length]].concat(AL.CATEGORIAS_CONVIDADO.map(([id, n, ic]) => [id, n, ic, r.porCategoria[id] || 0]))
      .map(([id, n, ic, c]) => `<button class="chip ${S.cat === id ? "on" : ""}" data-act="convidados:cat" data-id="${id}" aria-pressed="${S.cat === id}">${ic ? ic + " " : ""}${n} <span class="cnt">${c}</span></button>`).join("")}</div>`;
    h += `<div class="seg">${[["todos", "Todos"], ["faltaEnviar", `Falta enviar (${r.faltaEnviar})`], ["semResposta", "Sem resposta"], ["confirmados", "Confirmados"]]
      .map(([id, n]) => `<button data-act="convidados:filtro" data-f="${id}" class="${S.filtro === id ? "on" : ""}">${n}</button>`).join("")}</div>`;
    if (gs.length > 8) h += `<div class="busca"><span aria-hidden="true">🔍</span><input id="gBusca" data-foco type="search" value="${esc(S.busca)}" placeholder="Buscar convidado" aria-label="Buscar convidado"></div>`;
    const vis = AL.filtrarConvidados(gs, S.filtro, S.cat, S.busca).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    h += vis.length ? `<div class="card list">${vis.map(g => linhaConvidado(g, e)).join("")}</div>` : `<p class="note center">Ninguém neste filtro.</p>`;
    return h + `<p class="hint">📤 enviado · 📬 recebido · toque na presença para mudar entre sem resposta, vai e não vai.</p>`;
  }

  function convFormView(e) {
    const g = S.gform; const i = g.nascimento ? AL.idadeEm(g.nascimento, e.data || hoje()) : inteiroOuNulo(g.idade);
    let h = `<header class="hdr"><div class="t"><h2>${g.id ? "Convidado" : "Novo convidado"}</h2><p>${esc(e.nome)}</p></div><button class="x" data-act="convidados:cancelarConv">Cancelar</button></header>
      <form id="gForm" autocomplete="off" class="wiz">
      <label>Nome completo<input name="nome" value="${esc(g.nome)}" maxlength="80" placeholder="Ex.: Maria Souza"></label>
      <p class="lbl">Categoria</p>${chipsHTML("convidados:gCat", AL.CATEGORIAS_CONVIDADO, g.categoria)}
      <div class="duas" style="margin-top:18px"><label>Nascimento <span class="opt">(opcional)</span><input type="date" name="nascimento" value="${esc(g.nascimento)}"></label>
        <label>ou idade<input type="number" name="idade" min="0" max="120" inputmode="numeric" value="${esc(g.nascimento ? "" : g.idade)}" ${g.nascimento ? "disabled placeholder='pela data'" : ""}></label></div>
      ${i != null ? `<p class="hint" style="margin-top:-6px">No dia da festa: ${i} ${i === 1 ? "ano" : "anos"}, ${FX[AL.faixaDaIdade(i)][1].toLowerCase()}.</p>`
        : `<label class="check"><input type="checkbox" name="crianca" ${g.crianca ? "checked" : ""}> <span>É criança (sem idade informada)</span></label>`}
      <p class="lbl">Acompanhantes</p><div class="qty grande"><button type="button" data-act="convidados:gAcomp" data-d="-1" aria-label="Menos">−</button><span>${+g.acompanhantes || 0}</span><button type="button" data-act="convidados:gAcomp" data-d="1" aria-label="Mais">+</button></div>
      <p class="hint">Acompanhantes contam como adultos.</p>
      <p class="lbl">Presença</p>${chipsHTML("convidados:gPres", AL.PRESENCA, g.presenca || "sem")}
      <label class="check" style="margin-top:14px"><input type="checkbox" name="enviado" ${g.enviado ? "checked" : ""}> <span>Convite enviado</span></label>
      <label class="check"><input type="checkbox" name="recebido" ${g.recebido ? "checked" : ""}> <span>Convite recebido</span></label>
      <button type="submit" class="primary">${g.id ? "Salvar" : "Adicionar"}</button></form>`;
    if (g.id) h += `<button class="danger" data-act="convidados:excluirConv">Remover convidado</button>`;
    return h;
  }
  function lerConv() {
    const fm = document.getElementById("gForm"); if (!fm) return; const g = S.gform;
    g.nome = fm.elements.nome.value; g.nascimento = fm.elements.nascimento.value; if (!fm.elements.idade.disabled) g.idade = fm.elements.idade.value;
    if (fm.elements.crianca) g.crianca = fm.elements.crianca.checked;
    g.enviado = fm.elements.enviado.checked; g.recebido = fm.elements.recebido.checked;
  }

  /* ---------- convite ---------- */
  function conviteView(e) {
    const c = S.convite;
    return `<header class="hdr"><button class="back" data-act="convidados:fecharConvite" aria-label="Voltar">←</button><div class="t"><h2>Convite</h2><p>${esc(e.nome)}</p></div></header>
      <p class="lbl">Modelo</p>${chipsHTML("convidados:modelo", AL.MODELOS_CONVITE.map(([id, n]) => [id, n]), c.modelo)}
      <label class="wiz" style="display:block;margin-top:16px">Texto (pode editar)<textarea id="cvTexto" rows="9" maxlength="1000">${esc(c.texto)}</textarea></label>
      <canvas id="cvImg" width="1080" height="1350" class="cv-prev" aria-label="Prévia do convite em imagem"></canvas>
      <div class="cv-acts">
        <button class="primary" data-act="convidados:whats">Enviar texto no WhatsApp</button>
        <button class="btn2" data-act="convidados:imagem">Compartilhar imagem</button>
        <button class="btn2" data-act="convidados:copiar">Copiar texto</button></div>
      <p class="hint">No WhatsApp você escolhe para quem mandar. Depois volte e marque 📤 em quem já recebeu.</p>`;
  }
  function quebrar(ctx, texto, largura) {
    const out = [];
    texto.split("\n").forEach(par => {
      if (!par.trim()) { out.push(""); return; }
      let linha = "";
      par.split(" ").forEach(p => { const t = linha ? linha + " " + p : p; if (ctx.measureText(t).width > largura && linha) { out.push(linha); linha = p; } else linha = t; });
      out.push(linha);
    });
    return out;
  }
  function desenharConvite() {
    const cv = document.getElementById("cvImg"); if (!cv || !S.convite) return;
    const ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#FFF4E6"); g.addColorStop(1, "#FFE0EC");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#E58FB0"; ctx.lineWidth = 10; ctx.strokeRect(50, 50, W - 100, H - 100);
    ctx.fillStyle = "#3B2A35"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let tam = 54, linhas;
    do { ctx.font = `600 ${tam}px system-ui, -apple-system, sans-serif`; linhas = quebrar(ctx, S.convite.texto, W - 220); tam -= 2; } while (linhas.length * tam * 1.45 > H - 260 && tam > 26);
    const alt = tam * 1.45; let y = H / 2 - (linhas.length - 1) * alt / 2;
    linhas.forEach(l => { ctx.fillText(l, W / 2, y); y += alt; });
  }
  const imagemBlob = () => new Promise(res => { const cv = document.getElementById("cvImg"); cv ? cv.toBlob(res, "image/png") : res(null); });

  MOD.convidados = {
    id: "convidados", nome: "Convidados", icone: "👥", desc: "Lista e confirmação",
    resumo: () => { const prox = festas().filter(e => !e.data || e.data >= hoje())[0]; if (!prox) return "Nenhuma festa marcada";
      const r = AL.resumoConvidados(prox); return `${esc(prox.nome)} · ${r.confirmados} confirmados`; },
    abrir() { S.eform = null; S.gform = null; S.convite = null; },
    abrirEvento(id) { if (festa(id)) { S.evento = id; S.eform = null; S.gform = null; S.convite = null; } },
    view() {
      if (S.eform) return festaFormView(S.eform, "convidados");
      const e = S.evento && festa(S.evento);
      if (!e) return listaFestas("convidados", "Convidados", "Festas e eventos", e => { const r = AL.resumoConvidados(e); return `${r.convites} convites · ${r.confirmados} confirmados${r.faltaEnviar ? ` · ${r.faltaEnviar} falta enviar` : ""}`; });
      if (S.convite) { setTimeout(desenharConvite, 0); return conviteView(e); }
      if (S.gform) return convFormView(e);
      return eventoView(e);
    },
    acoes: Object.assign(acoesFesta("convidados", () => S.eform, f => { S.eform = f; }, e => { S.evento = e.id; }), {
      abrirFesta(el) { S.evento = el.dataset.id; S.filtro = "todos"; S.cat = "todas"; S.busca = ""; render(); window.scrollTo(0, 0); },
      voltar() { if (S.evento) { S.evento = null; render(); } else { state.view = "inicio"; render(); } window.scrollTo(0, 0); },
      cat(el) { S.cat = el.dataset.id; render(); },
      filtro(el) { S.filtro = el.dataset.f; render(); },
      marca(el) { const e = festa(S.evento); const g = e && e.convidados.find(x => x.id === el.dataset.id); if (!g || state.readonly) return;
        g[el.dataset.k] = !g[el.dataset.k]; if (el.dataset.k === "recebido" && g.recebido) g.enviado = true; gravar("festas", e); render(); },
      presenca(el) { const e = festa(S.evento); const g = e && e.convidados.find(x => x.id === el.dataset.id); if (!g || state.readonly) return;
        g.presenca = { sem: "sim", sim: "nao", nao: "sem" }[g.presenca || "sem"]; if (g.presenca !== "sem") { g.enviado = true; g.recebido = true; } gravar("festas", e); render(); },
      editarConv(el) { if (state.readonly) return; const e = festa(S.evento); const g = e && e.convidados.find(x => x.id === el.dataset.id); if (!g) return;
        S.gform = { ...g }; render(); window.scrollTo(0, 0); },
      cancelarConv() { S.gform = null; render(); },
      gCat(el) { lerConv(); S.gform.categoria = el.dataset.id; render(); },
      gPres(el) { lerConv(); S.gform.presenca = el.dataset.id; render(); },
      gAcomp(el) { lerConv(); S.gform.acompanhantes = Math.max(0, Math.min(20, (+S.gform.acompanhantes || 0) + +el.dataset.d)); render(); },
      excluirConv() { const e = festa(S.evento); const id = S.gform.id; const g = e.convidados.find(x => x.id === id); if (!g) return;
        const pos = e.convidados.indexOf(g); e.convidados.splice(pos, 1); gravar("festas", e); S.gform = null; render();
        toast(`${g.nome} removido(a)`, () => { const e2 = festa(S.evento); if (!e2) return; e2.convidados.splice(pos, 0, g); gravar("festas", e2); render(); }); },
      convite() { const e = festa(S.evento); const m = e.tipo === "aniversario-crianca" ? "infantil" : /^cha/.test(e.tipo) ? "cha" : "festa";
        S.convite = { modelo: m, texto: AL.textoConvite(e, m) }; render(); window.scrollTo(0, 0); },
      fecharConvite() { S.convite = null; render(); },
      modelo(el) { S.convite.modelo = el.dataset.id; S.convite.texto = AL.textoConvite(festa(S.evento), el.dataset.id); render(); },
      whats() { window.open("https://wa.me/?text=" + encodeURIComponent(S.convite.texto), "_blank", "noopener"); },
      copiar() { (navigator.clipboard ? navigator.clipboard.writeText(S.convite.texto) : Promise.reject()).then(() => toast("Texto copiado"), () => toast("Não deu para copiar. Selecione o texto e copie.")); },
      async imagem() {
        desenharConvite(); const blob = await imagemBlob(); if (!blob) return;
        const arq = new File([blob], "convite.png", { type: "image/png" });
        try { if (navigator.canShare && navigator.canShare({ files: [arq] })) { await navigator.share({ files: [arq], text: S.convite.texto }); return; } } catch (err) { if (err && err.name === "AbortError") return; }
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "convite.png"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast("Imagem salva. Envie pelo WhatsApp como foto.");
      },
      irCompras() { const id = S.evento; abrirModulo("festaCompras"); MOD.festaCompras.abrirEvento(id); render(); },
    }),
    input(e) {
      if (e.target.id === "gAdd") { S.txt = e.target.value; return true; }
      if (e.target.id === "gBusca") { S.busca = e.target.value; render(); return true; }
      if (e.target.id === "cvTexto") { S.convite.texto = e.target.value; desenharConvite(); return true; }
      return !!e.target.closest("#gForm, #eForm");
    },
    change(e) {
      if (!e.target.closest("#gForm")) return false;
      if (e.target.name === "nascimento" || e.target.name === "idade") { lerConv(); render(); return true; }
      return false;
    },
    submit(e) {
      if (e.target.id === "eForm") { MOD.convidados.acoes.submitFesta(); return true; }
      const ev = festa(S.evento);
      if (e.target.id === "gAddF") {
        const nomes = S.txt.split(/[,;\n]/).map(s => s.trim()).filter(Boolean); if (!nomes.length || !ev) return true;
        const cat = S.cat !== "todas" ? S.cat : "familia";
        nomes.forEach(n => ev.convidados.push({ id: uid(), nome: n.slice(0, 80), categoria: cat, acompanhantes: 0, enviado: false, recebido: false, presenca: "sem" }));
        gravar("festas", ev); S.txt = ""; render(); toast(nomes.length === 1 ? `${nomes[0]} adicionado(a)` : `${nomes.length} convidados adicionados`);
        return true;
      }
      if (e.target.id === "gForm") {
        lerConv(); const g = S.gform; if (!g.nome.trim()) { toast("Escreva o nome."); return true; }
        const dados = { nome: g.nome.trim().slice(0, 80), categoria: g.categoria || "familia", nascimento: g.nascimento || "", idade: g.nascimento ? "" : inteiroOuNulo(g.idade) ?? "",
          crianca: !!g.crianca, acompanhantes: +g.acompanhantes || 0, presenca: g.presenca || "sem", enviado: !!g.enviado || (g.presenca || "sem") !== "sem", recebido: !!g.recebido || (g.presenca || "sem") !== "sem" };
        const ex = g.id && ev.convidados.find(x => x.id === g.id);
        if (ex) Object.assign(ex, dados); else ev.convidados.push({ id: uid(), ...dados });
        gravar("festas", ev); S.gform = null; render(); toast("Convidado salvo");
        return true;
      }
      return false;
    },
  };

  /* ============ Compras para eventos ============ */
  const ORDEM_SEC = Object.fromEntries(AL.SECOES.map((s, i) => [s[0], i]));
  const ICONE_SEC = Object.fromEntries(AL.SECOES);
  function contagem(e, base, estimado) {
    const r = AL.resumoConvidados(e);
    if (base === "confirmados") return { adultos: r.adultosConf, criancas: r.criancasConf };
    if (base === "todos") return { adultos: r.adultos, criancas: r.criancas };
    return { adultos: +estimado.adultos || 0, criancas: +estimado.criancas || 0 };
  }
  function historicoManual(exceto) {
    const out = new Map();
    festas().filter(e => e.id !== exceto).forEach(e => (e.compras || []).filter(i => i.origem === "manual").forEach(i => { const k = AL.norm(i.nome); if (!out.has(k)) out.set(k, i); }));
    return [...out.values()];
  }
  function novoWiz(e) {
    const l = e.lista || {}; const r = AL.resumoConvidados(e);
    const base = l.base || (r.confirmados ? "confirmados" : r.convites ? "todos" : "estimado");
    return { passo: 0, tipo: e.tipo || "outro", base, adultos: l.adultos ?? 20, criancas: l.criancas ?? (e.tipo === "aniversario-crianca" ? 15 : 0),
      salao: l.salao || "medio", temas: l.temas ? [...l.temas] : [...(TIPO[e.tipo] || TIPO.outro)[3]], hist: true };
  }
  const PASSOS = ["Tipo", "Convidados", "Espaço", "O que vai ter"];
  function wizView(e) {
    const w = C.wiz; const r = AL.resumoConvidados(e);
    let h = `<header class="hdr"><div class="t"><h2>Lista da festa</h2><p>${esc(e.nome)}</p></div><button class="x" data-act="festaCompras:cancelarWiz">Cancelar</button></header>
      <div class="dots">${PASSOS.map((_, k) => `<i class="${k <= w.passo ? "on" : ""}"></i>`).join("")}</div><div class="wiz">`;
    if (w.passo === 0) h += `<h2 class="q">Que tipo de festa é?</h2><p class="sub">Cada tipo traz itens próprios (vela, chapeuzinho, balão da revelação…).</p>
      ${AL.TIPOS_EVENTO.map(([id, n, ic]) => `<button class="opt-card ${w.tipo === id ? "on" : ""}" data-act="festaCompras:wTipo" data-id="${id}"><span class="e">${ic}</span><span><b>${n}</b></span></button>`).join("")}`;
    if (w.passo === 1) {
      const c = contagem(e, w.base, w);
      h += `<h2 class="q">Quantas pessoas?</h2><p class="sub">As quantidades saem daqui. Dá para atualizar depois, quando mais gente confirmar.</p>
      ${[["confirmados", "Só os confirmados", `${r.adultosConf} adultos e ${r.criancasConf} crianças`, r.confirmados], ["todos", "Todos os convidados", `${r.adultos} adultos e ${r.criancas} crianças`, r.convites], ["estimado", "Vou estimar", "Digito o número", 1]]
        .map(([id, n, d, ok]) => `<button class="opt-card ${w.base === id ? "on" : ""}" data-act="festaCompras:wBase" data-id="${id}" ${ok ? "" : "disabled"}><span class="e">${id === "estimado" ? "✏️" : "👥"}</span><span><b>${n}</b><small>${ok ? d : "Ninguém na lista ainda"}</small></span></button>`).join("")}
      ${w.base === "estimado" ? `<div class="duas" style="margin-top:16px"><label>Adultos<input id="wAd" type="number" min="0" max="999" inputmode="numeric" value="${esc(w.adultos)}"></label><label>Crianças<input id="wCr" type="number" min="0" max="999" inputmode="numeric" value="${esc(w.criancas)}"></label></div>`
        : `<p class="note center">Total: ${c.adultos + c.criancas} pessoas</p>`}`;
    }
    if (w.passo === 2) h += `<h2 class="q">Qual o tamanho do espaço?</h2><p class="sub">Para calcular balões, toalhas e enfeites.</p>
      ${AL.SALOES.map(([id, n, d]) => `<button class="opt-card ${w.salao === id ? "on" : ""}" data-act="festaCompras:wSalao" data-id="${id}"><span class="e">${{ pequeno: "🏠", medio: "🏡", grande: "🏛️" }[id]}</span><span><b>${n}</b><small>${d}</small></span></button>`).join("")}`;
    if (w.passo === 3) {
      const hist = historicoManual(e.id);
      h += `<h2 class="q">O que a festa vai ter?</h2><p class="sub">Já deixamos marcado o mais comum para ${esc((TIPO[w.tipo] || TIPO.outro)[1].toLowerCase())}.</p>
      ${chipsMulti("festaCompras:wTema", AL.TEMAS_EVENTO, w.temas)}
      ${hist.length ? `<label class="check" style="margin-top:18px"><input type="checkbox" id="wHist" ${w.hist ? "checked" : ""}> <span>Incluir o que você acrescentou nas outras festas (${hist.slice(0, 4).map(i => esc(i.nome)).join(", ")}${hist.length > 4 ? "…" : ""})</span></label>` : ""}`;
    }
    h += `</div><div class="wiz-nav">${w.passo === PASSOS.length - 1 ? `<button class="primary" data-act="festaCompras:gerar">Gerar lista</button>` : `<button class="primary" data-act="festaCompras:wProx">Continuar</button>`}
      ${w.passo ? `<button class="btn2" data-act="festaCompras:wVolta" style="margin-top:10px;width:100%">Voltar</button>` : ""}</div>`;
    return h;
  }
  function lerWiz() { const a = document.getElementById("wAd"), c = document.getElementById("wCr"), hs = document.getElementById("wHist");
    if (a) C.wiz.adultos = Math.max(0, +a.value || 0); if (c) C.wiz.criancas = Math.max(0, +c.value || 0); if (hs) C.wiz.hist = hs.checked; }

  function linhaCompra(i, k) {
    return `<div class="it ${i.comprado ? "done" : ""}">
      <button class="chk" data-act="festaCompras:toggle" data-k="${k}" aria-label="Marcar ${esc(i.nome)}" ${state.readonly ? "disabled" : ""}>${i.comprado ? "✓" : ""}</button>
      <span class="nm">${esc(i.nome)}${i.manual || i.origem === "manual" ? `<small class="dono">${i.origem === "manual" ? "você acrescentou" : "quantidade ajustada por você"}</small>` : ""}</span>
      ${state.readonly ? `<span class="qty"><span>${AL.fmtQtd(i.qtd)}</span></span>` : `<div class="qty"><button data-act="festaCompras:qtd" data-d="-1" data-k="${k}" aria-label="Menos">−</button><span>${AL.fmtQtd(i.qtd)}</span><button data-act="festaCompras:qtd" data-d="1" data-k="${k}" aria-label="Mais">+</button></div>
      <button class="del" data-act="festaCompras:del" data-k="${k}" aria-label="Remover ${esc(i.nome)}">×</button>`}</div>`;
  }
  function listaView(e) {
    const its = e.compras || []; const l = e.lista || {};
    const atual = l.base && l.base !== "estimado" ? contagem(e, l.base, l) : null;
    const mudou = atual && (atual.adultos !== l.adultos || atual.criancas !== l.criancas);
    const feitos = its.filter(i => i.comprado).length;
    let h = cabecalho("Compras da festa", esc(e.nome), "", "festaCompras:voltar") + bannerHTML();
    h += `<div class="card prog ${its.length && feitos === its.length ? "done" : ""}"><div class="row"><div class="big">${feitos === its.length ? "Tudo comprado! 🎉" : feitos + " de " + its.length}</div>
      <span>${(l.adultos || 0) + (l.criancas || 0)} pessoas · ${l.adultos || 0} ${l.adultos === 1 ? "adulto" : "adultos"}, ${l.criancas || 0} ${l.criancas === 1 ? "criança" : "crianças"}</span></div><div class="bar"><i style="width:${its.length ? Math.round(feitos * 100 / its.length) : 0}%"></i></div></div>`;
    if (mudou && !state.readonly) h += `<div class="card aviso-conv"><p>A lista de convidados mudou: agora são <b>${atual.adultos} adultos e ${atual.criancas} crianças</b> ${l.base === "confirmados" ? "confirmados" : "convidados"}.</p>
      <button class="btn2" data-act="festaCompras:atualizar">Atualizar quantidades</button></div>`;
    if (!state.readonly) h += `<form class="add" id="fcAddF" autocomplete="off"><input id="fcAdd" data-foco value="${esc(C.txt)}" placeholder="＋ Acrescentar item" aria-label="Acrescentar item">
      <button type="submit" class="go" aria-label="Adicionar">＋</button></form><p class="hint">O que você acrescentar aparece como sugestão nas próximas festas.</p>`;
    const secs = [...new Set(its.map(i => i.secao || "Outros"))].sort((a, b) => (ORDEM_SEC[a] ?? 99) - (ORDEM_SEC[b] ?? 99));
    secs.forEach(sec => { const doSec = its.map((i, k) => [i, k]).filter(([i]) => (i.secao || "Outros") === sec);
      h += grupoHTML("festa|" + e.id + "|" + sec, `${ICONE_SEC[sec] || "📦"} ${esc(sec)}`, doSec.filter(([i]) => i.comprado).length, doSec.length, doSec.map(([i, k]) => linhaCompra(i, k)).join("")); });
    if (!state.readonly) h += `<div class="acoes-conv" style="margin-top:18px"><button class="btn2" data-act="festaCompras:paraMercado">🛒 Mandar o que falta para a Lista de compras</button>
      <button class="btn2" data-act="festaCompras:refazer">↺ Refazer a lista</button></div>`;
    return h + `<p class="hint">Quantidades são uma sugestão por pessoa (ex.: 12 salgados por adulto, 6 por criança). Ajuste com − e + e o app não muda mais esse item ao atualizar.</p>`;
  }

  MOD.festaCompras = {
    id: "festaCompras", nome: "Compras de festa", icone: "🎉", desc: "Lista sugerida para eventos",
    resumo: () => { const prox = festas().filter(e => (!e.data || e.data >= hoje()) && (e.compras || []).length)[0];
      if (!prox) return "Monte a lista de uma festa"; const f = prox.compras.filter(i => !i.comprado).length; return `${esc(prox.nome)} · ${f ? f + " itens faltam" : "tudo comprado"}`; },
    abrir() { C.wiz = null; S.eform = null; },
    abrirEvento(id) { const e = festa(id); if (!e) return; C.evento = id; S.eform = null; C.wiz = (e.compras || []).length ? null : novoWiz(e); },
    view() {
      if (S.eform) return festaFormView(S.eform, "festaCompras");
      const e = C.evento && festa(C.evento);
      if (!e) return listaFestas("festaCompras", "Compras de festa", "Escolha a festa", e => (e.compras || []).length ? `${e.compras.filter(i => !i.comprado).length} de ${e.compras.length} itens faltam` : "Lista ainda não montada");
      if (C.wiz) return wizView(e);
      return listaView(e);
    },
    acoes: Object.assign(acoesFesta("festaCompras", () => S.eform, f => { S.eform = f; }, e => { MOD.festaCompras.abrirEvento(e.id); }), {
      abrirFesta(el) { MOD.festaCompras.abrirEvento(el.dataset.id); render(); window.scrollTo(0, 0); },
      voltar() { if (C.evento) { C.evento = null; C.wiz = null; render(); } else { state.view = "inicio"; render(); } window.scrollTo(0, 0); },
      cancelarWiz() { const e = festa(C.evento); C.wiz = null; if (!e || !(e.compras || []).length) C.evento = null; render(); },
      wTipo(el) { C.wiz.tipo = el.dataset.id; C.wiz.temas = [...(TIPO[el.dataset.id] || TIPO.outro)[3]]; render(); },
      wBase(el) { lerWiz(); C.wiz.base = el.dataset.id; render(); },
      wSalao(el) { C.wiz.salao = el.dataset.id; render(); },
      wTema(el) { const t = C.wiz.temas, id = el.dataset.id, k = t.indexOf(id); k >= 0 ? t.splice(k, 1) : t.push(id); lerWiz(); render(); },
      wProx() { lerWiz(); const e = festa(C.evento);
        if (C.wiz.passo === 1) { const c = contagem(e, C.wiz.base, C.wiz); if (c.adultos + c.criancas <= 0) { toast("Informe pelo menos uma pessoa."); return; } }
        C.wiz.passo++; render(); window.scrollTo(0, 0); },
      wVolta() { lerWiz(); C.wiz.passo--; render(); window.scrollTo(0, 0); },
      gerar() {
        lerWiz(); const e = festa(C.evento); const w = C.wiz; const c = contagem(e, w.base, w);
        const nova = AL.gerarListaEvento({ tipo: w.tipo, adultos: c.adultos, criancas: c.criancas, salao: w.salao, temas: w.temas }, w.hist ? historicoManual(e.id) : []);
        const manuais = (e.compras || []).filter(i => i.origem === "manual" && !nova.some(n => AL.norm(n.nome) === AL.norm(i.nome)));
        e.tipo = w.tipo; e.compras = nova.concat(manuais); e.lista = { base: w.base, adultos: c.adultos, criancas: c.criancas, salao: w.salao, temas: [...w.temas] };
        gravar("festas", e); C.wiz = null; render(); window.scrollTo(0, 0); toast(`Lista pronta: ${e.compras.length} itens`);
      },
      refazer() { const e = festa(C.evento);
        state.confirm = { titulo: "Refazer a lista?", msg: "As quantidades voltam ao cálculo. O que você acrescentou à mão continua.", ok: "Refazer", fn: () => { C.wiz = novoWiz(e); } }; render(); },
      atualizar() { const e = festa(C.evento); const l = e.lista; const c = contagem(e, l.base, l);
        e.compras = AL.recalcularListaEvento(e.compras, c.adultos, c.criancas, l.salao); Object.assign(l, c); gravar("festas", e); render(); toast("Quantidades atualizadas"); },
      toggle(el) { const e = festa(C.evento); const i = e.compras[+el.dataset.k]; if (!i) return; i.comprado = !i.comprado; gravar("festas", e); render(); },
      qtd(el) { const e = festa(C.evento); const i = e.compras[+el.dataset.k]; if (!i) return; const passo = (i.regra && i.regra.passo) || 1;
        i.qtd = Math.max(passo, Math.round((i.qtd + passo * +el.dataset.d) * 100) / 100); if (i.origem !== "manual") i.manual = true; gravar("festas", e); render(); },
      del(el) { const e = festa(C.evento); const k = +el.dataset.k; const i = e.compras[k]; if (!i) return; e.compras.splice(k, 1); gravar("festas", e); render();
        toast(`${i.nome} removido`, () => { const e2 = festa(C.evento); if (!e2) return; e2.compras.splice(k, 0, i); gravar("festas", e2); render(); }); },
      paraMercado() { const e = festa(C.evento); const falta = (e.compras || []).filter(i => !i.comprado); if (!falta.length) { toast("Nada faltando."); return; }
        let n = 0; falta.forEach(i => { const nome = i.nome.replace(/\s*\([^)]*\)\s*$/, ""); const q = Math.max(1, Math.ceil(i.qtd));
          const ex = lista("compras").find(x => AL.norm(x.nome) === AL.norm(nome) && !x.comprado);
          if (ex) { ex.qtd = Math.max(ex.qtd, q); gravar("compras", ex); } else { gravar("compras", { id: uid(), nome: nome.slice(0, 60), qtd: q, secao: i.secao || "Outros", comprado: false, festa: e.id, criadoEm: new Date().toISOString() }); n++; } });
        toast(`${falta.length} itens na Lista de compras${n < falta.length ? " (alguns já estavam lá)" : ""}`); render(); },
    }),
    input(e) { if (e.target.id === "fcAdd") { C.txt = e.target.value; return true; } return !!e.target.closest("#eForm") || e.target.id === "wAd" || e.target.id === "wCr"; },
    submit(e) {
      if (e.target.id === "eForm") { MOD.festaCompras.acoes.submitFesta(); return true; }
      if (e.target.id !== "fcAddF") return false;
      const ev = festa(C.evento); const partes = AL.partesDoTexto(C.txt); if (!partes.length || !ev) return true;
      partes.forEach(p => ev.compras.push({ nome: p.nome.slice(0, 60), secao: AL.secaoDe(p.nome, cfg("compras").memoria || {}), unidade: "un", qtd: p.qtd, regra: null, comprado: false, origem: "manual" }));
      gravar("festas", ev); C.txt = ""; render(); toast("Item acrescentado");
      return true;
    },
  };
})();
