// AllSet · módulo 2: Lista de compras (por seção do mercado, com itens frequentes).
(function () {
  const S = { filtro: "todos", busca: "", txt: "", edit: null };
  const itens = () => lista("compras");
  const memoria = () => cfg("compras").memoria || {};
  const ordemSec = Object.fromEntries(AL.SECOES.map((s, i) => [s[0], i]));
  const iconeSec = Object.fromEntries(AL.SECOES);

  const chave = n => AL.norm(n).replace(/s$/, ""); // "leites" e "leite" são o mesmo item
  function adicionar(texto) {
    const partes = AL.partesDoTexto(texto); const add = [];
    partes.forEach(p => {
      const ex = itens().find(i => chave(i.nome) === chave(p.nome));
      if (ex) { ex.qtd = Math.max(ex.qtd, p.qtd); ex.comprado = false; gravar("compras", ex); add.push(ex.nome); return; }
      const it = { id: uid(), nome: p.nome.slice(0, 60), qtd: p.qtd, secao: AL.secaoDe(p.nome, memoria()), comprado: false, criadoEm: new Date().toISOString() };
      gravar("compras", it); add.push(it.nome);
    });
    if (add.length) { render(); toast("Adicionado: " + add.join(", ")); }
  }

  function linha(i) {
    return `<div class="it ${i.comprado ? "done" : ""}">
      <button class="chk" data-act="compras:toggle" data-id="${i.id}" aria-label="Marcar ${esc(i.nome)}" ${state.readonly ? "disabled" : ""}>${i.comprado ? "✓" : ""}</button>
      <span class="nm" data-act="compras:editar" data-id="${i.id}">${esc(i.nome)}</span>
      ${state.readonly ? `<span class="qty"><span>${i.qtd}</span></span>` : `<div class="qty"><button data-act="compras:qtd" data-d="-1" data-id="${i.id}" aria-label="Menos">−</button><span>${i.qtd}</span><button data-act="compras:qtd" data-d="1" data-id="${i.id}" aria-label="Mais">+</button></div>
      <button class="del" data-act="compras:del" data-id="${i.id}" aria-label="Remover ${esc(i.nome)}">×</button>`}</div>`;
  }

  function editarModal() {
    const i = pegar("compras", S.edit); if (!i) return "";
    return `<div class="modal" data-act="compras:fecharEdit"><div class="box" data-stop="1"><h2>Editar item</h2>
      <input id="cEditNome" class="minput" value="${esc(i.nome)}" maxlength="60" aria-label="Nome do item">
      <p class="bloco-l" style="margin-top:0">Seção do mercado</p>
      ${chipsHTML("compras:secao", AL.SECOES.map(([n, ic]) => [n, n, ic]), i.secao)}
      <div class="acts" style="margin-top:20px"><button data-act="compras:fecharEdit">Cancelar</button><button class="ok neutral" data-act="compras:salvarEdit">Salvar</button></div></div></div>`;
  }

  function view() {
    const todos = itens(); const faltam = todos.filter(i => !i.comprado).length; const comprados = todos.length - faltam;
    const q = AL.norm(S.busca);
    const vis = todos.filter(i => (S.filtro === "todos" || !i.comprado) && (!q || AL.norm(i.nome).includes(q)));
    let h = cabecalho("Lista de compras", todos.length ? `${faltam} ${faltam === 1 ? "item falta" : "itens faltam"}` : "Mercado e casa") + bannerHTML();
    if (todos.length) {
      const pc = Math.round(comprados * 100 / todos.length);
      h += `<div class="card prog ${comprados === todos.length ? "done" : ""}"><div class="row"><div class="big">${comprados === todos.length ? "Tudo no carrinho! 🛒" : pc + "%"}</div>
        <span>${comprados} de ${todos.length} no carrinho</span></div><div class="bar"><i style="width:${pc}%"></i></div></div>`;
    }
    if (!state.readonly) {
      const freq = AL.frequentes(memoria(), todos);
      h += `<section class="card bloco"><h3 class="bloco-t">＋ Adicionar</h3>
        <form class="add" id="cAddF" autocomplete="off"><input id="cAdd" data-foco value="${esc(S.txt)}" placeholder="Ex.: 2 leites, pão, bananas" enterkeyhint="done" aria-label="Novo item">
        <button type="submit" class="go" aria-label="Adicionar">＋</button></form>
        <p class="hint">Separe vários itens por vírgula. A seção do mercado vem sozinha.</p>
        ${freq.length ? `<p class="bloco-l">Você costuma comprar</p><div class="chips rolar">${freq.map(f => `<button type="button" class="chip" data-act="compras:freq" data-nome="${esc(f.nome)}">＋ ${esc(f.nome)}</button>`).join("")}</div>` : ""}
      </section>`;
    }
    if (!todos.length) return h + vazio("🛒", "Lista vazia", "Adicione o que falta em casa. Os itens que você mais compra aparecem como sugestão.") + editarModal();
    h += `<div class="busca"><span aria-hidden="true">🔍</span><input id="cBusca" data-foco type="search" value="${esc(S.busca)}" placeholder="Buscar na lista" aria-label="Buscar na lista">
        ${S.busca ? `<button data-act="compras:limparBusca" aria-label="Limpar busca">×</button>` : ""}</div>
      <div class="seg"><button data-act="compras:filtro" data-f="todos" class="${S.filtro === "todos" ? "on" : ""}">Todos</button>
        <button data-act="compras:filtro" data-f="faltam" class="${S.filtro === "faltam" ? "on" : ""}">Faltam (${faltam})</button></div>`;
    const secs = [...new Set(vis.map(i => i.secao || "Outros"))].sort((a, b) => (ordemSec[a] ?? 99) - (ordemSec[b] ?? 99));
    if (!vis.length) h += `<div class="cheer">${q ? `Nada com “${esc(S.busca)}”.` : "Tudo no carrinho! 🎉"}</div>`;
    secs.forEach(sec => {
      const all = todos.filter(i => (i.secao || "Outros") === sec);
      const mostrar = vis.filter(i => (i.secao || "Outros") === sec).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      h += grupoHTML("compras|" + sec, `${iconeSec[sec] || "📦"} ${esc(sec)}`, all.filter(i => i.comprado).length, all.length, mostrar.map(linha).join(""));
    });
    if (comprados && !state.readonly) h += `<button class="primary" data-act="compras:terminar">✓ Terminei a compra (${comprados})</button>
      <p class="note center">Os itens marcados saem da lista e entram no seu histórico.</p>`;
    return h + editarModal();
  }

  MOD.compras = {
    id: "compras", nome: "Compras", icone: "🛒", desc: "Lista do mercado",
    resumo: () => { const n = itens().filter(i => !i.comprado).length; return n ? `${n} ${n === 1 ? "item" : "itens"} para comprar` : "Lista em dia"; },
    view,
    acoes: {
      toggle(el) { const i = pegar("compras", el.dataset.id); if (!i || state.readonly) return; i.comprado = !i.comprado; gravar("compras", i); render(); },
      qtd(el) { const i = pegar("compras", el.dataset.id); if (!i) return; i.qtd = Math.max(1, Math.min(999, i.qtd + +el.dataset.d)); gravar("compras", i); render(); },
      del(el) { const i = pegar("compras", el.dataset.id); if (!i) return; remover("compras", i.id); render();
        toast("Removido: " + i.nome, () => { gravar("compras", i); render(); }); },
      freq(el) { adicionar(el.dataset.nome); },
      filtro(el) { S.filtro = el.dataset.f; render(); },
      limparBusca() { S.busca = ""; render(); },
      editar(el) { if (state.readonly) return; S.edit = el.dataset.id; render(); },
      secao(el) { const i = pegar("compras", S.edit); if (i) { const n = document.getElementById("cEditNome"); if (n) i.nome = n.value.trim() || i.nome; i.secao = el.dataset.id; render(); } },
      fecharEdit(el, e) { if (e && e.target.closest("[data-stop]") && !e.target.closest("button")) return; S.edit = null; render(); },
      salvarEdit() {
        const i = pegar("compras", S.edit); if (!i) return;
        const n = (document.getElementById("cEditNome").value || "").trim(); if (n) i.nome = n.slice(0, 60);
        gravar("compras", i);
        // lembra a seção escolhida para as próximas vezes
        const mem = clone(memoria()); const k = AL.norm(i.nome); mem[k] = Object.assign(mem[k] || { nome: i.nome, vezes: 0 }, { secao: i.secao });
        gravarCfg("compras", { memoria: mem }); S.edit = null; render();
      },
      terminar() {
        const antes = clone(itens()), memAntes = clone(memoria());
        const r = AL.fecharCompra(itens(), memoria(), hoje());
        itens().filter(i => i.comprado).forEach(i => remover("compras", i.id));
        gravarCfg("compras", { memoria: r.memoria }); render();
        toast(`${r.fechados} ${r.fechados === 1 ? "item guardado" : "itens guardados"} no histórico.`, () => {
          antes.forEach(i => gravar("compras", i)); gravarCfg("compras", { memoria: memAntes }); render(); });
      },
    },
    input(e) {
      if (e.target.id === "cBusca") { S.busca = e.target.value; render(); return true; }
      if (e.target.id === "cAdd") { S.txt = e.target.value; return true; }
      return false;
    },
    submit(e) {
      if (e.target.id !== "cAddF") return false;
      const inp = document.getElementById("cAdd"); const v = inp.value; S.txt = ""; inp.value = "";
      adicionar(v); const ni = document.getElementById("cAdd"); ni && ni.focus(); return true;
    },
  };
})();
