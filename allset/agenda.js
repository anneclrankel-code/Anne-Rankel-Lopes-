// AllSet · módulo 5: Agenda da família (dia, semana e mês), com viagens, tarefas, manutenção e festas.
(function () {
  const S = { modo: "semana", ref: null, pessoa: "todas", form: null, sel: null };
  const ALTURA = 44; // px por hora
  const COR_ORIGEM = { viagem: "#2F80ED", tarefa: "#4C9A2A", manutencao: "#8D6E63", festa: "#D9468F", agenda: "var(--pri)" };
  const ORIGEM_TXT = { viagem: "Viagem", tarefa: "Tarefa", manutencao: "Manutenção", festa: "Festa", agenda: "Compromisso" };

  function itensPeriodo(de, ate) {
    const viagens = Object.entries(typeof trips === "object" ? trips : {}).map(([id, t]) => ({ id, nome: t.nome, inicio: t.inicio, fim: t.fim,
      pessoas: (t.viajantes || []).map(v => v.pessoaId).filter(Boolean) }));
    const tarefas = lista("tarefas").filter(t => AL.recorrente(t) || !t.feita);
    return AL.itensAgenda({ compromissos: lista("agenda"), viagens, tarefas, manutencao: lista("manutencao"), festas: lista("festas") }, de, ate)
      .map(i => ({ ...i, fim: i.fim || (i.inicio && !i.diaInteiro ? fimPadrao(i.inicio) : ""), cor: (i.pessoas || []).length ? corPessoa(i.pessoas[0]) : COR_ORIGEM[i.origem] || "var(--pri)" }));
  }
  const fimPadrao = ini => { const m = Math.min(AL.minutos(ini) + 60, 23 * 60 + 59); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const filtrados = (de, ate) => itensPeriodo(de, ate).filter(i => S.pessoa === "todas" || (i.pessoas || []).includes(S.pessoa));

  /* ---------- navegação ---------- */
  function periodo() {
    const r = S.ref;
    if (S.modo === "dia") return [r, r];
    if (S.modo === "semana") { const d = AL.inicioSemana(r); return [d, AL.somaDias(d, 6)]; }
    const sem = AL.semanasDoMes(+r.slice(0, 4), +r.slice(5, 7)); return [sem[0][0], sem[sem.length - 1][6]];
  }
  function tituloPeriodo() {
    const r = S.ref, [y, m, d] = r.split("-").map(Number);
    if (S.modo === "dia") return dataCurta2(r) + (y !== +hoje().slice(0, 4) ? " " + y : "");
    if (S.modo === "mes") return AL.MESES[m - 1].replace(/^./, c => c.toUpperCase()) + " " + y;
    const [a, b] = periodo(), ma = +a.slice(5, 7), mb = +b.slice(5, 7);
    return ma === mb ? `${+a.slice(8)} a ${+b.slice(8)} de ${AL.MESES[ma - 1]}` : `${+a.slice(8)} ${MES_CURTO[ma - 1]} a ${+b.slice(8)} ${MES_CURTO[mb - 1]}`;
  }
  function mover(n) {
    if (S.modo === "dia") S.ref = AL.somaDias(S.ref, n);
    else if (S.modo === "semana") S.ref = AL.somaDias(S.ref, 7 * n);
    else { let [y, m] = S.ref.split("-").map(Number); m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.ref = `${y}-${String(m).padStart(2, "0")}-01`; S.sel = null; }
  }

  /* ---------- pedaços ---------- */
  const horario = i => i.diaInteiro ? "Dia todo" : i.inicio + (i.fim ? "–" + i.fim : "");
  function itemLinha(i) {
    const quem = (i.pessoas || []).map(pessoa).filter(Boolean);
    return `<button class="ag-it" data-act="agenda:item" data-id="${esc(i.id)}" data-o="${i.origem}" data-ref="${esc(i.ref || i.id)}">
      <i style="background:${i.cor}"></i><span class="ag-h">${esc(horario(i))}</span>
      <span class="ag-tt"><b>${esc(i.titulo)}</b><small>${[ORIGEM_TXT[i.origem], i.local ? "📍 " + esc(i.local) : "", quem.map(p => iconeDe(p) + " " + esc(p.nome)).join(", ")].filter(Boolean).join(" · ")}</small></span></button>`;
  }
  const blocoDiaInteiro = (itens, compacto) => itens.filter(i => i.diaInteiro).map(i =>
    `<button class="ag-dia-inteiro" style="--c:${i.cor}" data-act="agenda:item" data-id="${esc(i.id)}" data-o="${i.origem}" data-ref="${esc(i.ref || i.id)}" title="${esc(i.titulo)}">${esc(compacto ? i.titulo.replace(/^\S+\s/, "") : i.titulo)}</button>`).join("");

  /** Grade de horários (dia ou semana): uma coluna por data. */
  function grade(datas) {
    const itens = filtrados(datas[0], datas[datas.length - 1]); const comHora = itens.filter(i => !i.diaInteiro && i.inicio);
    let hIni = 7, hFim = 22;
    comHora.forEach(i => { hIni = Math.min(hIni, Math.floor(AL.minutos(i.inicio) / 60)); hFim = Math.max(hFim, Math.ceil((AL.minutos(i.fim) ?? AL.minutos(i.inicio) + 60) / 60)); });
    hFim = Math.min(24, hFim);
    const semana = datas.length > 1, h0 = hoje();
    let h = `<div class="ag-grade ${semana ? "sem" : "dia"}" style="--cols:${datas.length}">`;
    if (semana) h += `<div class="ag-cab"><span></span>${datas.map(d => `<button class="ag-dcab ${d === h0 ? "hoje" : ""}" data-act="agenda:irDia" data-d="${d}"><small>${SEM_CURTA[AL.diaSemana(d)]}</small><b>${+d.slice(8)}</b></button>`).join("")}</div>`;
    const inteiros = datas.map(d => blocoDiaInteiro(itens.filter(i => i.data === d), semana));
    if (inteiros.some(Boolean)) h += `<div class="ag-cab ag-int"><span class="ag-hr">dia</span>${inteiros.map(x => `<div>${x}</div>`).join("")}</div>`;
    h += `<div class="ag-corpo" style="height:${(hFim - hIni) * ALTURA}px"><div class="ag-horas">${Array.from({ length: hFim - hIni }, (_, k) => `<span style="top:${k * ALTURA}px">${String(hIni + k).padStart(2, "0")}h</span>`).join("")}</div>`;
    datas.forEach(d => {
      h += `<div class="ag-col ${d === h0 ? "hoje" : ""}">`;
      if (!state.readonly) for (let k = hIni; k < hFim; k++) h += `<button class="ag-slot" style="top:${(k - hIni) * ALTURA}px;height:${ALTURA}px" data-act="agenda:novo" data-d="${d}" data-h="${k}" aria-label="Novo compromisso ${dataCurta(d)} às ${k}h" tabindex="-1"></button>`;
      AL.lado(comHora.filter(i => i.data === d)).forEach(i => {
        const top = (i.ini - hIni * 60) * ALTURA / 60, alt = Math.max(20, (i.fimM - i.ini) * ALTURA / 60 - 2);
        h += `<button class="ag-ev" style="top:${top}px;height:${alt}px;left:calc(${i.col * 100 / i.cols}% + 1px);width:calc(${100 / i.cols}% - 2px);--c:${i.cor}"
          data-act="agenda:item" data-id="${esc(i.id)}" data-o="${i.origem}" data-ref="${esc(i.ref || i.id)}"><b>${esc(i.titulo)}</b>${semana ? "" : `<small>${esc(horario(i))}${i.local ? " · " + esc(i.local) : ""}</small>`}</button>`;
      });
      if (d === h0) { const n = new Date(); const m = n.getHours() * 60 + n.getMinutes(); if (m >= hIni * 60 && m <= hFim * 60) h += `<i class="ag-agora" style="top:${(m - hIni * 60) * ALTURA / 60}px"></i>`; }
      h += `</div>`;
    });
    return h + `</div></div>`;
  }

  function mesView() {
    const [y, m] = S.ref.split("-").map(Number); const sem = AL.semanasDoMes(y, m);
    const itens = filtrados(sem[0][0], sem[sem.length - 1][6]); const h0 = hoje();
    const sel = S.sel || (h0.slice(0, 7) === S.ref.slice(0, 7) ? h0 : S.ref.slice(0, 8) + "01");
    let h = `<div class="ag-mes"><div class="ag-msem">${SEM_CURTA.map(s => `<span>${s}</span>`).join("")}</div>`;
    sem.forEach(s => { h += `<div class="ag-msem">` + s.map(d => { const doDia = itens.filter(i => i.data === d);
      return `<button class="ag-mdia ${d.slice(0, 7) !== S.ref.slice(0, 7) ? "fora" : ""} ${d === h0 ? "hoje" : ""} ${d === sel ? "sel" : ""}" data-act="agenda:selDia" data-d="${d}" aria-label="${dataCurta(d)}: ${doDia.length} ${doDia.length === 1 ? "item" : "itens"}">
        <b>${+d.slice(8)}</b><span class="ag-pts">${doDia.slice(0, 3).map(i => `<i style="background:${i.cor}" title="${esc(i.titulo)}"></i>`).join("")}${doDia.length > 3 ? `<em>+${doDia.length - 3}</em>` : ""}</span></button>`; }).join("") + `</div>`; });
    h += `</div>`;
    const doSel = itens.filter(i => i.data === sel);
    h += `<h3 class="sec-t">${esc(dataCurta2(sel))}${state.readonly ? "" : `<button class="lite" data-act="agenda:novo" data-d="${sel}" style="margin-left:auto">＋ Adicionar</button>`}</h3>`;
    h += doSel.length ? `<div class="card list ag-lista">${doSel.map(itemLinha).join("")}</div>` : `<p class="note">Nada marcado neste dia.</p>`;
    return h;
  }

  function legenda() {
    const usadas = casa.filter(p => p.id).map(p => `<span><i style="background:${corPessoa(p.id)}"></i>${esc(p.nome)}</span>`);
    return `<div class="ag-leg">${usadas.join("")}<span><i style="background:${COR_ORIGEM.viagem}"></i>Viagens</span><span><i style="background:${COR_ORIGEM.festa}"></i>Festas</span><span><i style="background:${COR_ORIGEM.tarefa}"></i>Tarefas</span><span><i style="background:${COR_ORIGEM.manutencao}"></i>Manutenção</span></div>`;
  }

  function principal() {
    S.ref = S.ref || hoje();
    let h = cabecalho("Agenda", "Compromissos da família", state.readonly ? "" : `<button class="x" data-act="agenda:novo">＋ Novo</button>`) + bannerHTML();
    h += `<div class="seg">${[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([id, n]) => `<button data-act="agenda:modo" data-m="${id}" class="${S.modo === id ? "on" : ""}">${n}</button>`).join("")}
      <button class="lite" data-act="agenda:hoje">Hoje</button></div>
      <div class="ag-nav"><button data-act="agenda:mover" data-n="-1" aria-label="Anterior">‹</button><b>${esc(tituloPeriodo())}</b><button data-act="agenda:mover" data-n="1" aria-label="Próximo">›</button></div>`;
    if (casa.length) h += `<div class="chips rolar filtro-p">${[["todas", "👥", "Todos"]].concat(casa.map(p => [p.id, iconeDe(p), p.nome]))
      .map(([id, ic, nm]) => `<button class="chip fchip ${S.pessoa === id ? "on" : ""}" data-act="agenda:pessoa" data-id="${id}" aria-pressed="${S.pessoa === id}">${ic} ${esc(nm)}</button>`).join("")}</div>`;
    if (S.modo === "mes") h += mesView();
    else if (S.modo === "dia") {
      h += grade([S.ref]);
      const doDia = filtrados(S.ref, S.ref);
      h += doDia.length ? `<h3 class="sec-t">Lista do dia</h3><div class="card list ag-lista">${doDia.map(itemLinha).join("")}</div>` : `<p class="note center">Nada marcado. Toque num horário para adicionar.</p>`;
    } else { const d0 = AL.inicioSemana(S.ref); h += grade(Array.from({ length: 7 }, (_, k) => AL.somaDias(d0, k))); }
    return h + legenda() + `<p class="hint">A agenda junta seus compromissos com as viagens, os prazos das tarefas, a manutenção agendada e as festas. Sincronizar com o Google Agenda e avisos ficam para uma próxima versão.</p>`;
  }

  /* ---------- formulário de compromisso ---------- */
  function novaForm(c, data, hora) {
    if (c) return { ...c, pessoas: [...(c.pessoas || [])] };
    const h = hora != null ? String(hora).padStart(2, "0") + ":00" : "09:00";
    return { id: null, titulo: "", data: data || S.ref || hoje(), inicio: h, fim: String(Math.min(23, parseInt(h) + 1)).padStart(2, "0") + ":00", diaInteiro: false, local: "", pessoas: [], notas: "" };
  }
  function formView() {
    const f = S.form;
    let h = `<header class="hdr"><div class="t"><h2>${f.id ? "Editar compromisso" : "Novo compromisso"}</h2></div><button class="x" data-act="agenda:cancelar">Cancelar</button></header>
      <form id="aForm" autocomplete="off" class="wiz">
      <label>O quê?<input name="titulo" value="${esc(f.titulo)}" placeholder="Ex.: Pediatra do Davi" maxlength="80"></label>
      <label>Data<input type="date" name="data" value="${esc(f.data)}" required></label>
      <label class="check"><input type="checkbox" name="diaInteiro" ${f.diaInteiro ? "checked" : ""}> <span>Dia todo</span></label>
      ${f.diaInteiro ? "" : `<div class="duas"><label>Começa<input type="time" name="inicio" value="${esc(f.inicio)}"></label><label>Termina<input type="time" name="fim" value="${esc(f.fim)}"></label></div>`}
      <label>Local <span class="opt">(opcional)</span><input name="local" value="${esc(f.local)}" placeholder="Ex.: Clínica Sorriso" maxlength="80"></label>
      <p class="lbl">Quem vai</p>${casa.length ? pessoasMulti("agenda:fPessoa", f.pessoas) : `<p class="hint">Cadastre as pessoas da casa no início para dar uma cor a cada uma.</p>`}
      <label style="margin-top:18px">Observações <span class="opt">(opcional)</span><textarea name="notas" rows="2" maxlength="300">${esc(f.notas)}</textarea></label>
      <button type="submit" class="primary">${f.id ? "Salvar" : "Adicionar à agenda"}</button></form>`;
    if (f.id) h += `<button class="danger" data-act="agenda:excluir">Excluir compromisso</button>`;
    return h;
  }
  function lerForm() {
    const fm = document.getElementById("aForm"); if (!fm) return;
    ["titulo", "data", "local", "notas"].forEach(k => { S.form[k] = fm.elements[k].value; });
    S.form.diaInteiro = fm.elements.diaInteiro.checked;
    if (fm.elements.inicio) { S.form.inicio = fm.elements.inicio.value; S.form.fim = fm.elements.fim.value; }
  }

  MOD.agenda = {
    id: "agenda", nome: "Agenda", icone: "📅", desc: "Compromissos da família",
    itensPeriodo,
    resumo: () => { const h0 = hoje(); const n = itensPeriodo(h0, AL.somaDias(h0, 6)).length; return n ? `${n} ${n === 1 ? "item" : "itens"} nos próximos 7 dias` : "Semana livre"; },
    abrir() { S.form = null; S.ref = hoje(); S.sel = null; },
    view: () => S.form ? formView() : principal(),
    acoes: {
      modo(el) { S.modo = el.dataset.m; if (S.modo === "mes") S.sel = S.ref; render(); },
      hoje() { S.ref = hoje(); S.sel = null; render(); },
      mover(el) { mover(+el.dataset.n); render(); },
      pessoa(el) { S.pessoa = el.dataset.id; render(); },
      irDia(el) { S.modo = "dia"; S.ref = el.dataset.d; render(); },
      selDia(el) { S.sel = el.dataset.d; S.ref = el.dataset.d; render(); },
      novo(el) { if (state.readonly) return; S.form = novaForm(null, el.dataset.d, el.dataset.h); render(); window.scrollTo(0, 0);
        setTimeout(() => { const i = document.querySelector("#aForm input[name=titulo]"); i && i.focus(); }, 30); },
      item(el) {
        const o = el.dataset.o, ref = el.dataset.ref;
        if (o === "agenda") { if (state.readonly) return; const c = pegar("agenda", ref); if (c) { S.form = novaForm(c); render(); window.scrollTo(0, 0); } return; }
        if (o === "viagem") { if (trips[ref]) { state.view = "viagem"; state.tripId = ref; state.filtro = "todos"; state.busca = ""; state.filtroPessoa = "todas"; state.addPara = "geral"; render(); window.scrollTo(0, 0); } return; }
        if (o === "tarefa") { abrirModulo("tarefas"); MOD.tarefas.acoes.editar({ dataset: { id: ref } }); return; }
        if (o === "manutencao") { abrirModulo("manutencao"); MOD.manutencao.abrirItem(ref); render(); return; }
        if (o === "festa") { abrirModulo("convidados"); MOD.convidados.abrirEvento(ref); render(); }
      },
      cancelar() { S.form = null; render(); },
      fPessoa(el) { lerForm(); const a = S.form.pessoas, id = el.dataset.id; const k = a.indexOf(id); k >= 0 ? a.splice(k, 1) : a.push(id); render(); },
      excluir() { const c = pegar("agenda", S.form.id); if (!c) return;
        state.confirm = { titulo: "Excluir compromisso?", msg: c.titulo, ok: "Excluir", fn: () => { remover("agenda", c.id); S.form = null; toast("Compromisso excluído"); } }; render(); },
    },
    input: e => !!e.target.closest("#aForm"),
    change(e) { if (e.target.name === "diaInteiro" && e.target.closest("#aForm")) { lerForm(); render(); return true; } return false; },
    submit(e) {
      if (e.target.id !== "aForm") return false;
      lerForm(); const f = S.form; const titulo = f.titulo.trim();
      if (!titulo) { toast("Dê um nome ao compromisso."); return true; }
      if (!f.data) { toast("Escolha a data."); return true; }
      if (!f.diaInteiro && !f.inicio) { toast("Escolha o horário ou marque “Dia todo”."); return true; }
      if (!f.diaInteiro && f.fim && f.fim <= f.inicio) f.fim = "";
      const c = f.id ? pegar("agenda", f.id) : { id: uid() };
      Object.assign(c, { titulo: titulo.slice(0, 80), data: f.data, diaInteiro: f.diaInteiro, inicio: f.diaInteiro ? "" : f.inicio, fim: f.diaInteiro ? "" : f.fim,
        local: f.local.trim().slice(0, 80), pessoas: f.pessoas.filter(id => pessoa(id)), notas: f.notas.trim().slice(0, 300) });
      gravar("agenda", c); S.ref = c.data; S.sel = c.data; S.form = null; render(); window.scrollTo(0, 0); toast(f.id ? "Compromisso salvo" : "Adicionado à agenda");
      return true;
    },
  };
})();
