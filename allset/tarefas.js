// AllSet · módulo 4: Lista de tarefas (grupos, responsável, prazo e repetição).
(function () {
  const S = { pessoa: "todas", txt: "", form: null };
  const tarefas = () => lista("tarefas");
  const grupos = () => cfg("tarefas").grupos || [];
  const feita = t => AL.tarefaFeita(t, hoje());
  const REP_TXT = { diaria: "todo dia", semanal: "toda semana", mensal: "todo mês" };

  function novaForm(t) {
    return t ? { id: t.id, titulo: t.titulo, grupo: t.grupo || "", responsavel: t.responsavel || "", prazo: t.prazo || "", repetir: t.repetir || "nao" }
      : { id: null, titulo: S.txt.trim(), grupo: S.ultimoGrupo || (grupos()[0] || {}).id || "", responsavel: "", prazo: "", repetir: "nao" };
  }
  const ordemTarefa = (a, b) => (feita(a) ? 1 : 0) - (feita(b) ? 1 : 0) || (a.prazo || "9").localeCompare(b.prazo || "9") || (a.ordem || 0) - (b.ordem || 0);

  function linha(t) {
    const ok = feita(t), atras = AL.tarefaAtrasada(t, hoje()), p = pessoa(t.responsavel);
    const meta = [p ? `${iconeDe(p)} ${esc(p.nome)}` : "", t.prazo && !AL.recorrente(t) ? `<span class="${atras ? "atrasada" : ""}">${atras ? "atrasada · " : "até "}${esc(dataCurta(t.prazo))}</span>` : "",
      AL.recorrente(t) ? "↻ " + REP_TXT[t.repetir] : ""].filter(Boolean).join(" · ");
    return `<div class="it ${ok ? "done" : ""}">
      <button class="chk" data-act="tarefas:toggle" data-id="${t.id}" aria-label="Marcar ${esc(t.titulo)}" ${state.readonly ? "disabled" : ""}>${ok ? "✓" : ""}</button>
      <span class="nm" data-act="tarefas:editar" data-id="${t.id}">${esc(t.titulo)}${meta ? `<small class="dono">${meta}</small>` : ""}</span></div>`;
  }

  function listaView() {
    const todas = tarefas();
    const vis = todas.filter(t => S.pessoa === "todas" || t.responsavel === S.pessoa);
    const nf = vis.filter(feita).length;
    let h = cabecalho("Tarefas", `Olá, ${esc((sessao && sessao.nome || "").split(" ")[0] || "você")}!`) + bannerHTML();
    const pc = vis.length ? Math.round(nf * 100 / vis.length) : 0;
    h += `<div class="card prog ${vis.length && nf === vis.length ? "done" : ""}"><div class="row"><div class="big">${vis.length && nf === vis.length ? "Tudo feito! ✨" : nf + " de " + vis.length}</div>
      <span>tarefas feitas</span></div><div class="bar"><i style="width:${pc}%"></i></div></div>`;
    if (!state.readonly) h += `<form class="add" id="tAddF" autocomplete="off"><input id="tAdd" data-foco value="${esc(S.txt)}" placeholder="＋ Nova tarefa…" enterkeyhint="next" aria-label="Nova tarefa">
      <button type="submit" class="go" aria-label="Continuar">＋</button></form><p class="hint">Depois você escolhe o grupo, quem faz, o prazo e se repete.</p>`;
    if (casa.length) h += `<div class="chips rolar filtro-p" aria-label="Filtrar por pessoa">${[["todas", "👥", "Todos"]].concat(casa.map(p => [p.id, iconeDe(p), p.nome]))
      .map(([id, ic, nm]) => `<button class="chip fchip ${S.pessoa === id ? "on" : ""}" data-act="tarefas:pessoa" data-id="${id}" aria-pressed="${S.pessoa === id}">${ic} ${esc(nm)}</button>`).join("")}</div>`;
    if (!todas.length && !grupos().length) return h + vazio("✅", "Nenhuma tarefa ainda", "Crie grupos como Trabalho, Casa e Filho, e marque o que já foi feito.");
    const gs = grupos().concat(vis.some(t => !grupos().some(g => g.id === t.grupo)) ? [{ id: "", nome: "Sem grupo" }] : []);
    gs.forEach(g => {
      const doGrupo = vis.filter(t => g.id ? t.grupo === g.id : !grupos().some(x => x.id === t.grupo)).sort(ordemTarefa);
      if (!doGrupo.length && S.pessoa !== "todas") return;
      const r = AL.resumoGrupo(doGrupo, hoje());
      const extra = g.id && !state.readonly ? ` <button class="ren" data-act="tarefas:renomearGrupo" data-id="${g.id}" aria-label="Renomear ${esc(g.nome)}">✎</button><button class="ren" data-act="tarefas:apagarGrupo" data-id="${g.id}" aria-label="Apagar grupo ${esc(g.nome)}">×</button>` : "";
      h += grupoHTML("tarefas|" + g.id, esc(g.nome), r.feitas, r.total,
        doGrupo.length ? doGrupo.map(linha).join("") : `<div class="it vazio-grupo">Nenhuma tarefa neste grupo.</div>`, extra);
    });
    if (!state.readonly) h += `<button class="lite novo-grupo" data-act="tarefas:novoGrupo">＋ Novo grupo</button>`;
    return h;
  }

  function formView() {
    const f = S.form; const gs = grupos();
    let h = `<header class="hdr"><div class="t"><h2>${f.id ? "Editar tarefa" : "Nova tarefa"}</h2></div><button class="x" data-act="tarefas:cancelar">Cancelar</button></header>
      <form id="tForm" autocomplete="off" class="wiz">
      <label>Tarefa<input name="titulo" value="${esc(f.titulo)}" placeholder="Ex.: Buscar material da escola" maxlength="80" ${f.titulo ? "" : "autofocus"}></label>
      <p class="lbl">Grupo</p>${chipsHTML("tarefas:fGrupo", gs.map(g => [g.id, g.nome]).concat([["__novo", "＋ Novo"]]), f.grupo)}
      <p class="lbl" style="margin-top:18px">Responsável <span>(opcional)</span></p>${pessoasChips("tarefas:fResp", f.responsavel, true)}
      <label style="margin-top:18px">${AL.recorrente(f) ? "Começa em" : "Prazo"} <span class="opt">(opcional)</span><input type="date" name="prazo" value="${esc(f.prazo)}"></label>
      <p class="lbl">Repetir</p>${chipsHTML("tarefas:fRep", AL.REPETIR, f.repetir)}
      <button type="submit" class="primary">${f.id ? "Salvar" : "Adicionar tarefa"}</button>
      ${f.grupo ? `<p class="note center">A tarefa entra no grupo ${esc((gs.find(g => g.id === f.grupo) || {}).nome || "")}</p>` : ""}
      </form>`;
    if (f.id) h += `<button class="danger" data-act="tarefas:excluir">Excluir tarefa</button>`;
    return h;
  }
  const lerForm = () => { const fm = document.getElementById("tForm"); if (!fm) return; S.form.titulo = fm.elements.titulo.value; S.form.prazo = fm.elements.prazo.value; };

  function pedirNome(titulo, atual, ok) {
    state.confirm = { titulo, msg: "", input: atual || "", ok: "Salvar", fn: v => { v = (v || "").trim(); if (v) ok(v.slice(0, 30)); } };
    render(); setTimeout(() => { const i = document.getElementById("modalInput"); if (i) { i.focus(); i.select(); } }, 30);
  }
  function criarGrupo(nome) { const g = { id: "g" + uid().slice(0, 8), nome }; gravarCfg("tarefas", { grupos: grupos().concat([g]) }); return g; }

  MOD.tarefas = {
    id: "tarefas", nome: "Tarefas", icone: "✅", desc: "O que fazer",
    resumo: () => { const h0 = hoje(); const pend = tarefas().filter(t => !feita(t));
      const hojeN = pend.filter(t => t.repetir === "diaria" || (t.prazo && t.prazo <= h0 && !AL.recorrente(t))).length;
      return pend.length ? (hojeN ? `${hojeN} para hoje · ` : "") + `${pend.length} ${pend.length === 1 ? "pendente" : "pendentes"}` : "Tudo feito ✓"; },
    abrir() { S.form = null; },
    view: () => S.form ? formView() : listaView(),
    acoes: {
      toggle(el) { const t = pegar("tarefas", el.dataset.id); if (!t || state.readonly) return;
        if (AL.recorrente(t)) t.feitaEm = feita(t) ? null : hoje(); else { t.feita = !t.feita; t.feitaEm = t.feita ? hoje() : null; }
        gravar("tarefas", t); render(); },
      pessoa(el) { S.pessoa = el.dataset.id; render(); },
      editar(el) { if (state.readonly) return; S.form = novaForm(pegar("tarefas", el.dataset.id)); render(); window.scrollTo(0, 0); },
      cancelar() { S.form = null; render(); },
      fGrupo(el) { lerForm();
        if (el.dataset.id === "__novo") { pedirNome("Novo grupo", "", n => { const g = criarGrupo(n); S.form.grupo = g.id; }); return; }
        S.form.grupo = el.dataset.id; render(); },
      fResp(el) { lerForm(); S.form.responsavel = el.dataset.id; render(); },
      fRep(el) { lerForm(); S.form.repetir = el.dataset.id; render(); },
      excluir() { const t = pegar("tarefas", S.form.id); if (!t) return;
        state.confirm = { titulo: "Excluir tarefa?", msg: t.titulo, ok: "Excluir", fn: () => { remover("tarefas", t.id); S.form = null; toast("Tarefa excluída"); } }; render(); },
      novoGrupo() { pedirNome("Novo grupo", "", criarGrupo); },
      renomearGrupo(el) { const g = grupos().find(x => x.id === el.dataset.id); if (!g) return;
        pedirNome("Renomear grupo", g.nome, n => gravarCfg("tarefas", { grupos: grupos().map(x => x.id === g.id ? { ...x, nome: n } : x) })); },
      apagarGrupo(el) { const g = grupos().find(x => x.id === el.dataset.id); if (!g) return; const n = tarefas().filter(t => t.grupo === g.id).length;
        state.confirm = { titulo: `Apagar o grupo ${g.nome}?`, msg: n ? `As ${n} tarefas dele vão para “Sem grupo”.` : "O grupo está vazio.", ok: "Apagar",
          fn: () => gravarCfg("tarefas", { grupos: grupos().filter(x => x.id !== g.id) }) }; render(); },
    },
    input(e) { if (e.target.id === "tAdd") { S.txt = e.target.value; return true; } return !!e.target.closest("#tForm"); },
    submit(e) {
      if (e.target.id === "tAddF") { S.form = novaForm(null); S.txt = ""; render(); window.scrollTo(0, 0);
        const i = document.querySelector("#tForm input[name=titulo]"); if (i && !S.form.titulo) i.focus(); return true; }
      if (e.target.id !== "tForm") return false;
      lerForm(); const f = S.form; const titulo = f.titulo.trim();
      if (!titulo) { toast("Escreva a tarefa."); return true; }
      const t = f.id ? pegar("tarefas", f.id) : { id: uid(), ordem: Date.now(), feita: false };
      Object.assign(t, { titulo: titulo.slice(0, 80), grupo: f.grupo, responsavel: f.responsavel, prazo: f.prazo, repetir: f.repetir });
      gravar("tarefas", t); S.ultimoGrupo = f.grupo; S.form = null; render(); window.scrollTo(0, 0);
      toast(f.id ? "Tarefa salva" : "Tarefa adicionada");
      return true;
    },
  };
})();
