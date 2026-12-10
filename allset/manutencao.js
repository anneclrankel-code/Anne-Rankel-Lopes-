// AllSet · módulo 3: Manutenção da casa (problemas, reparos e melhorias, com orçamento do mês).
(function () {
  const S = { filtro: "pendente", form: null };
  const itens = () => lista("manutencao");
  const orcamento = () => Number(cfg("manutencao").orcamento) || 0;
  const NOME = arr => Object.fromEntries(arr.map(x => [x[0], x]));
  const URG = NOME(AL.URGENCIAS), TIPO = NOME(AL.TIPOS_MAN), PRI = NOME(AL.PRIORIDADES), STATUS = NOME(AL.STATUS_MAN);

  function novaForm(i) {
    i = i || {};
    return { id: i.id || null, titulo: i.titulo || "", tipo: i.tipo || "problema", urgencia: i.urgencia || "mes", prioridade: i.prioridade || "media",
      custo: reaisCampo(i.custo), custoReal: reaisCampo(i.custoReal), status: i.status || "pendente", agendadoPara: i.agendadoPara || "",
      agendadoHora: i.agendadoHora || "", notas: i.notas || "" };
  }

  function linha(i, plano) {
    const cabe = plano.cabe.includes(i.id), agu = plano.aguarda.includes(i.id);
    const tag = i.status === "pendente" && orcamento() ? (cabe ? `<span class="tag ok">cabe no orçamento</span>` : agu ? `<span class="tag wait">pode aguardar</span>` : "") : "";
    const custo = i.status === "concluido" && i.custoReal != null ? i.custoReal : i.custo;
    const meta = [`${(TIPO[i.tipo] || [])[2] || ""} ${(TIPO[i.tipo] || [])[1] || ""}`, i.status !== "concluido" ? `${URG[i.urgencia] ? URG[i.urgencia][2] + " " + URG[i.urgencia][1] : ""}` : "concluído " + (i.concluidoEm ? dataCurta(i.concluidoEm) : ""),
      i.agendadoPara && i.status !== "concluido" ? `📅 ${dataCurta(i.agendadoPara)}${i.agendadoHora ? " " + i.agendadoHora : ""}` : ""].filter(x => x.trim()).join(" · ");
    return `<div class="it man ${i.status === "concluido" ? "done" : ""}" data-act="manutencao:editar" data-id="${i.id}">
      <span class="st st-${i.status}" aria-hidden="true"></span>
      <span class="nm">${esc(i.titulo)}<small class="dono">${meta}</small>${tag}</span>
      <span class="valor">${custo ? reais(custo) : "—"}</span></div>`;
  }

  function orcamentoCard(plano) {
    const orc = orcamento();
    if (!orc) return `<section class="card bloco orc"><h3 class="bloco-t">💰 Orçamento do mês</h3><p class="hint">Defina quanto dá para gastar por mês. O app ordena os itens por urgência e prioridade e mostra o que cabe agora e o que pode aguardar.</p>
      ${state.readonly ? "" : `<button class="btn2" data-act="manutencao:orcamento">Definir orçamento</button>`}</section>`;
    const usado = plano.gasto + plano.andamento, prevPend = orc - usado - Math.max(0, plano.sobra);
    const pc = v => Math.max(0, Math.min(100, v * 100 / orc));
    return `<section class="card bloco orc"><h3 class="bloco-t">💰 Orçamento de ${AL.MESES[+hoje().slice(5, 7) - 1]} <button class="lite" data-act="manutencao:orcamento" style="margin-left:auto">${reais(orc)} ✎</button></h3>
      <div class="orc-bar" role="img" aria-label="Gasto ${reais(plano.gasto)}, em andamento ${reais(plano.andamento)}, cabe ainda ${reais(prevPend)}">
        <i class="g" style="width:${pc(plano.gasto)}%"></i><i class="a" style="width:${pc(plano.andamento)}%"></i><i class="p" style="width:${pc(prevPend)}%"></i></div>
      <div class="orc-leg"><span><i class="g"></i>Gasto ${reais(plano.gasto)}</span><span><i class="a"></i>Em andamento ${reais(plano.andamento)}</span><span><i class="p"></i>Cabe agora ${reais(prevPend)}</span></div>
      <p class="hint">${plano.disponivel < 0 ? `⚠️ O mês já passou ${reais(-plano.disponivel)} do orçamento.` : `Sobra ${reais(plano.sobra)} depois do que cabe.`}${plano.aguarda.length ? ` ${plano.aguarda.length} ${plano.aguarda.length === 1 ? "item pode" : "itens podem"} aguardar o próximo mês.` : ""}</p></section>`;
  }

  function listaView() {
    const todos = itens(); const plano = AL.planoOrcamento(todos, orcamento(), hoje());
    const cont = s => todos.filter(i => i.status === s).length;
    let h = cabecalho("Manutenção", todos.length ? `${cont("pendente")} pendentes · ${cont("andamento")} em andamento` : "Consertos e melhorias") + bannerHTML();
    h += orcamentoCard(plano);
    if (!state.readonly) h += `<button class="primary" data-act="manutencao:novo" style="margin:4px 0 18px">＋ Novo item</button>`;
    if (!todos.length) return h + vazio("🔧", "Nada para consertar", "Anote problemas, reparos e melhorias com urgência e custo estimado.");
    h += `<div class="seg">${AL.STATUS_MAN.concat([["todos", "Todos"]]).map(([id, nm]) => `<button data-act="manutencao:filtro" data-f="${id}" class="${S.filtro === id ? "on" : ""}">${nm}${id !== "todos" ? ` (${cont(id)})` : ""}</button>`).join("")}</div>`;
    const ordem = new Map(plano.ordem.map((id, k) => [id, k]));
    const vis = todos.filter(i => S.filtro === "todos" || i.status === S.filtro).sort((a, b) =>
      (a.status === "concluido") - (b.status === "concluido") || (ordem.get(a.id) ?? -1) - (ordem.get(b.id) ?? -1) || AL.ordemManutencao(a, b) || String(b.concluidoEm || "").localeCompare(String(a.concluidoEm || "")));
    if (!vis.length) return h + `<p class="note center">Nenhum item ${S.filtro === "concluido" ? "concluído" : S.filtro === "andamento" ? "em andamento" : "pendente"}.</p>`;
    if (S.filtro === "pendente" && orcamento()) {
      const c = vis.filter(i => plano.cabe.includes(i.id)), a = vis.filter(i => !plano.cabe.includes(i.id));
      if (c.length) h += `<h3 class="sec-t">Cabe no orçamento · ${reais(c.reduce((s, i) => s + (+i.custo || 0), 0))}</h3><div class="card list">${c.map(i => linha(i, plano)).join("")}</div>`;
      if (a.length) h += `<h3 class="sec-t">Pode aguardar · ${reais(a.reduce((s, i) => s + (+i.custo || 0), 0))}</h3><div class="card list">${a.map(i => linha(i, plano)).join("")}</div>`;
      return h + `<p class="hint">Ordem: urgência, depois prioridade, depois o mais barato primeiro.</p>`;
    }
    return h + `<div class="card list">${vis.map(i => linha(i, plano)).join("")}</div>`;
  }

  function formView() {
    const f = S.form;
    let h = `<header class="hdr"><div class="t"><h2>${f.id ? "Editar item" : "Novo item"}</h2></div><button class="x" data-act="manutencao:cancelar">Cancelar</button></header>
      <form id="mForm" autocomplete="off" class="wiz">
      <label>O que é?<input name="titulo" value="${esc(f.titulo)}" placeholder="Ex.: Torneira pingando no banheiro" maxlength="80"></label>
      <p class="lbl">Tipo</p>${chipsHTML("manutencao:fTipo", AL.TIPOS_MAN.map(([id, n, ic]) => [id, n, ic]), f.tipo)}
      <p class="lbl" style="margin-top:18px">Urgência</p>${chipsHTML("manutencao:fUrg", AL.URGENCIAS.map(([id, n, ic]) => [id, n, ic]), f.urgencia)}
      <p class="lbl" style="margin-top:18px">Prioridade</p>${chipsHTML("manutencao:fPri", AL.PRIORIDADES, f.prioridade)}
      <label style="margin-top:18px">Custo estimado (R$) <span class="opt">(opcional)</span><input name="custo" inputmode="decimal" value="${esc(f.custo)}" placeholder="Ex.: 150,00"></label>
      <p class="lbl">Status</p>${chipsHTML("manutencao:fStatus", AL.STATUS_MAN, f.status)}
      ${f.status === "concluido" ? `<label style="margin-top:18px">Quanto custou de verdade? <span class="opt">(opcional)</span><input name="custoReal" inputmode="decimal" value="${esc(f.custoReal)}" placeholder="Igual ao estimado"></label>` : ""}
      <div class="duas" style="margin-top:18px"><label>Agendado para <span class="opt">(opcional)</span><input type="date" name="agendadoPara" value="${esc(f.agendadoPara)}"></label>
        <label>Hora<input type="time" name="agendadoHora" value="${esc(f.agendadoHora)}"></label></div>
      <p class="hint" style="margin-top:-6px">Com data, o item aparece na agenda (visita do técnico, por exemplo).</p>
      <label>Observações <span class="opt">(opcional)</span><textarea name="notas" rows="3" maxlength="500" placeholder="Quem indicou, peça, medidas…">${esc(f.notas)}</textarea></label>
      <button type="submit" class="primary">${f.id ? "Salvar" : "Adicionar"}</button></form>`;
    if (f.id) h += `<button class="danger" data-act="manutencao:excluir">Excluir item</button>`;
    return h;
  }
  function lerForm() {
    const fm = document.getElementById("mForm"); if (!fm) return;
    ["titulo", "custo", "agendadoPara", "agendadoHora", "notas"].forEach(k => { S.form[k] = fm.elements[k].value; });
    if (fm.elements.custoReal) S.form.custoReal = fm.elements.custoReal.value;
  }
  const escolhe = k => el => { lerForm(); S.form[k] = el.dataset.id; render(); };

  MOD.manutencao = {
    id: "manutencao", nome: "Manutenção", icone: "🔧", desc: "Consertos e melhorias",
    resumo: () => { const p = itens().filter(i => i.status !== "concluido"); const u = p.filter(i => i.urgencia === "urgente" && i.status === "pendente").length;
      return p.length ? `${p.length} em aberto${u ? ` · ${u} ${u === 1 ? "urgente" : "urgentes"}` : ""}` : "Tudo em dia ✓"; },
    abrir() { S.form = null; },
    view: () => S.form ? formView() : listaView(),
    abrirItem(id) { const i = pegar("manutencao", id); if (i && !state.readonly) S.form = novaForm(i); },
    acoes: {
      filtro(el) { S.filtro = el.dataset.f; render(); },
      novo() { S.form = novaForm(null); render(); window.scrollTo(0, 0); },
      editar(el) { if (state.readonly) return; S.form = novaForm(pegar("manutencao", el.dataset.id)); render(); window.scrollTo(0, 0); },
      cancelar() { S.form = null; render(); },
      fTipo: escolhe("tipo"), fUrg: escolhe("urgencia"), fPri: escolhe("prioridade"), fStatus: escolhe("status"),
      excluir() { const i = pegar("manutencao", S.form.id); if (!i) return;
        state.confirm = { titulo: "Excluir item?", msg: i.titulo, ok: "Excluir", fn: () => { remover("manutencao", i.id); S.form = null; toast("Item excluído"); } }; render(); },
      orcamento() {
        state.confirm = { titulo: "Orçamento do mês", msg: "Quanto dá para gastar com manutenção por mês? (deixe vazio para não usar)", input: reaisCampo(orcamento()), ok: "Salvar",
          fn: v => { const c = String(v || "").trim() ? lerReais(v) : 0; if (c == null) { toast("Valor inválido. Ex.: 500 ou 500,00"); return; } gravarCfg("manutencao", { orcamento: c }); } };
        render(); setTimeout(() => { const i = document.getElementById("modalInput"); if (i) { i.inputMode = "decimal"; i.focus(); i.select(); } }, 30);
      },
    },
    input: e => !!e.target.closest("#mForm"),
    submit(e) {
      if (e.target.id !== "mForm") return false;
      lerForm(); const f = S.form; const titulo = f.titulo.trim();
      if (!titulo) { toast("Diga o que precisa ser feito."); return true; }
      const custo = f.custo.trim() ? lerReais(f.custo) : null, custoReal = f.custoReal && f.custoReal.trim() ? lerReais(f.custoReal) : null;
      if ((f.custo.trim() && custo == null) || (f.custoReal && f.custoReal.trim() && custoReal == null)) { toast("Valor inválido. Ex.: 150 ou 150,00"); return true; }
      const i = f.id ? pegar("manutencao", f.id) : { id: uid(), criadoEm: hoje() };
      const antes = i.status;
      Object.assign(i, { titulo: titulo.slice(0, 80), tipo: f.tipo, urgencia: f.urgencia, prioridade: f.prioridade, custo, status: f.status,
        custoReal: f.status === "concluido" ? custoReal : null, agendadoPara: f.agendadoPara, agendadoHora: f.agendadoPara ? f.agendadoHora : "", notas: f.notas.trim().slice(0, 500) });
      if (f.status === "concluido" && antes !== "concluido") i.concluidoEm = hoje();
      if (f.status !== "concluido") i.concluidoEm = null;
      gravar("manutencao", i); S.form = null; render(); window.scrollTo(0, 0); toast(f.id ? "Item salvo" : "Item adicionado");
      return true;
    },
  };
})();
