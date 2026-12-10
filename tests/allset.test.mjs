import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// logica.js é um script do navegador: carrega num contexto isolado e pega o AL.
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../allset/logica.js', import.meta.url), 'utf8'), ctx);
const AL = ctx.AL;
const plain = (x) => JSON.parse(JSON.stringify(x));
// Listas criadas no outro contexto: compara pelo conteúdo.
const eq = (actual, expected) => assert.deepEqual(plain(actual), expected);

test('compras: lê "2 leites, pão e três maçãs"', () => {
  eq(plain(AL.partesDoTexto('2 leites, pão e três maçãs')), [
    { nome: 'Leites', qtd: 2 }, { nome: 'Pão', qtd: 1 }, { nome: 'Maçãs', qtd: 3 }]);
  eq(plain(AL.partesDoTexto('comprar 1 kg de carne')), [{ nome: 'Kg de carne', qtd: 1 }]);
});

test('compras: seção do mercado pelo nome e pela escolha anterior', () => {
  assert.equal(AL.secaoDe('Bananas'), 'Hortifrúti');
  assert.equal(AL.secaoDe('Pão francês'), 'Padaria');
  assert.equal(AL.secaoDe('Papel higiênico'), 'Higiene');
  assert.equal(AL.secaoDe('Detergente'), 'Limpeza');
  assert.equal(AL.secaoDe('Leite condensado'), 'Mercearia');
  assert.equal(AL.secaoDe('Leite'), 'Frios e laticínios');
  assert.equal(AL.secaoDe('Coisa estranha'), 'Outros');
  assert.equal(AL.secaoDe('Ovos', { ovos: { secao: 'Frios e laticínios' } }), 'Frios e laticínios');
});

test('compras: terminar a compra conta no histórico e sugere os frequentes', () => {
  const itens = [
    { nome: 'Leite', secao: 'Frios e laticínios', comprado: true },
    { nome: 'Pão', secao: 'Padaria', comprado: true },
    { nome: 'Arroz', secao: 'Mercearia', comprado: false },
  ];
  let r = AL.fecharCompra(itens, {}, '2026-12-01');
  assert.equal(r.fechados, 2);
  eq(r.restantes.map((i) => i.nome), ['Arroz']);
  r = AL.fecharCompra([{ nome: 'Leite', secao: 'Frios e laticínios', comprado: true }], r.memoria, '2026-12-08');
  assert.equal(r.memoria.leite.vezes, 2);
  eq(AL.frequentes(r.memoria, []).map((i) => i.nome), ['Leite', 'Pão']);
  eq(AL.frequentes(r.memoria, [{ nome: 'leite' }]).map((i) => i.nome), ['Pão']);
});

test('manutenção: orçamento do mês mostra o que cabe e o que pode aguardar', () => {
  const itens = [
    { id: 'pintura', status: 'pendente', urgencia: 'espera', prioridade: 'media', custo: 150000 },
    { id: 'vazamento', status: 'pendente', urgencia: 'urgente', prioridade: 'alta', custo: 40000 },
    { id: 'tomada', status: 'pendente', urgencia: 'mes', prioridade: 'media', custo: 8000 },
    { id: 'portao', status: 'andamento', custo: 20000 },
    { id: 'chuveiro', status: 'concluido', concluidoEm: '2026-12-02', custo: 10000, custoReal: 12000 },
    { id: 'antigo', status: 'concluido', concluidoEm: '2026-11-20', custo: 99999 },
  ];
  const p = AL.planoOrcamento(itens, 100000, '2026-12-10');
  assert.equal(p.gasto, 12000);
  assert.equal(p.andamento, 20000);
  assert.equal(p.disponivel, 68000);
  eq(p.ordem, ['vazamento', 'tomada', 'pintura']);
  eq(p.cabe, ['vazamento', 'tomada']);
  eq(p.aguarda, ['pintura']);
  assert.equal(p.sobra, 20000);
  const semOrc = AL.planoOrcamento(itens, 0, '2026-12-10');
  assert.equal(semOrc.disponivel, null);
  eq(semOrc.cabe, []);
});

test('tarefas: recorrentes voltam a ficar por fazer no novo período', () => {
  const hoje = '2026-12-10'; // quinta-feira
  assert.equal(AL.inicioPeriodo('semanal', hoje), '2026-12-06');
  assert.equal(AL.inicioPeriodo('mensal', hoje), '2026-12-01');
  assert.equal(AL.tarefaFeita({ repetir: 'diaria', feitaEm: '2026-12-09' }, hoje), false);
  assert.equal(AL.tarefaFeita({ repetir: 'diaria', feitaEm: '2026-12-10' }, hoje), true);
  assert.equal(AL.tarefaFeita({ repetir: 'semanal', feitaEm: '2026-12-07' }, hoje), true);
  assert.equal(AL.tarefaFeita({ repetir: 'mensal', feitaEm: '2026-11-30' }, hoje), false);
  assert.equal(AL.tarefaFeita({ repetir: 'nao', feita: true }, hoje), true);
  assert.equal(AL.tarefaAtrasada({ prazo: '2026-12-09' }, hoje), true);
  assert.equal(AL.tarefaAtrasada({ prazo: '2026-12-09', feita: true }, hoje), false);
  assert.equal(AL.tarefaAtrasada({ prazo: '2026-12-09', repetir: 'semanal' }, hoje), false);
  const r = AL.resumoGrupo([{ feita: true }, { feita: false }, { repetir: 'diaria', feitaEm: hoje }], hoje);
  eq(plain(r), { feitas: 2, total: 3, completo: false });
});

test('tarefas: datas na agenda', () => {
  eq(plain(AL.ocorrenciasTarefa({ prazo: '2026-12-12' }, '2026-12-01', '2026-12-31')), ['2026-12-12']);
  eq(plain(AL.ocorrenciasTarefa({ prazo: '2026-11-30', repetir: 'semanal' }, '2026-12-01', '2026-12-20')), ['2026-12-07', '2026-12-14']);
  eq(plain(AL.ocorrenciasTarefa({ prazo: '2026-10-31', repetir: 'mensal' }, '2026-11-01', '2027-01-31')), ['2026-11-30', '2026-12-31', '2027-01-31']);
  eq(plain(AL.ocorrenciasTarefa({ prazo: '2026-12-01', repetir: 'diaria' }, '2026-12-01', '2026-12-31')), []);
});

test('agenda: semanas do mês e compromissos lado a lado', () => {
  const s = AL.semanasDoMes(2026, 12);
  assert.equal(s[0][0], '2026-11-29'); // domingo antes do dia 1
  assert.equal(s.length, 5);
  assert.ok(s.every((w) => w.length === 7));
  const l = AL.lado([
    { id: 'a', inicio: '09:00', fim: '10:00' },
    { id: 'b', inicio: '09:30', fim: '11:00' },
    { id: 'c', inicio: '11:00', fim: '12:00' },
  ]);
  const by = Object.fromEntries(l.map((x) => [x.id, x]));
  assert.equal(by.a.col, 0); assert.equal(by.b.col, 1); assert.equal(by.a.cols, 2);
  assert.equal(by.c.col, 0); assert.equal(by.c.cols, 1);
});

test('agenda: junta viagens, tarefas, manutenção e festas', () => {
  const it = AL.itensAgenda({
    compromissos: [{ id: 'c1', titulo: 'Dentista', data: '2026-12-11', inicio: '14:00', fim: '15:00' }],
    viagens: [{ id: 'v1', nome: 'Gramado', inicio: '2026-12-30', fim: '2027-01-02' }],
    tarefas: [{ id: 't1', titulo: 'Pagar luz', prazo: '2026-12-15' }],
    manutencao: [{ id: 'm1', titulo: 'Eletricista', agendadoPara: '2026-12-12', agendadoHora: '08:00', status: 'pendente' },
      { id: 'm2', titulo: 'Feito', agendadoPara: '2026-12-12', status: 'concluido' }],
    festas: [{ id: 'f1', nome: 'Aniversário do Davi', data: '2026-12-20', horario: '16:00' }],
  }, '2026-12-01', '2026-12-31');
  eq(it.map((x) => x.origem), ['agenda', 'manutencao', 'tarefa', 'festa', 'viagem', 'viagem']);
  assert.equal(it.filter((x) => x.origem === 'viagem').length, 2); // 30 e 31 de dezembro dentro do mês
});

test('convidados: idade no dia do evento e faixa etária', () => {
  assert.equal(AL.idadeEm('2020-12-20', '2026-12-19'), 5);
  assert.equal(AL.idadeEm('2020-12-20', '2026-12-20'), 6);
  assert.equal(AL.faixaDaIdade(1), 'bebe');
  assert.equal(AL.faixaDaIdade(12), 'crianca');
  assert.equal(AL.faixaDaIdade(15), 'adolescente');
  assert.equal(AL.faixaDaIdade(30), 'adulto');
  assert.equal(AL.faixaConvidado({ idade: 8 }, '2026-12-20'), 'crianca');
  assert.equal(AL.faixaConvidado({ crianca: true }, '2026-12-20'), 'crianca');
  assert.equal(AL.faixaConvidado({}, '2026-12-20'), 'adulto');
});

test('convidados: cobrança do buffet (isento, meia, inteira)', () => {
  const regras = { isentoAte: 3, meiaAte: 10 };
  assert.equal(AL.cobrancaConvidado({ idade: 2 }, regras, '2026-12-20'), 'isento');
  assert.equal(AL.cobrancaConvidado({ nascimento: '2016-12-21' }, regras, '2026-12-20'), 'meia'); // faz 10 no dia seguinte: tem 9
  assert.equal(AL.cobrancaConvidado({ idade: 11 }, regras, '2026-12-20'), 'inteira');
  assert.equal(AL.cobrancaConvidado({ crianca: true }, regras, '2026-12-20'), 'semIdade');
  assert.equal(AL.cobrancaConvidado({ idade: 2 }, null, '2026-12-20'), 'inteira');
});

test('convidados: resumo com acompanhantes, confirmados e filtros', () => {
  const evento = { data: '2026-12-20', regras: { isentoAte: 3, meiaAte: 10 }, convidados: [
    { id: 1, nome: 'Tia Rosa', categoria: 'familia', acompanhantes: 1, presenca: 'sim', enviado: true },
    { id: 2, nome: 'Pedro', categoria: 'escola', idade: 6, presenca: 'sim', enviado: true },
    { id: 3, nome: 'Lia', categoria: 'escola', idade: 2, presenca: 'sim', enviado: true },
    { id: 4, nome: 'Carlos', categoria: 'trabalho', presenca: 'nao', enviado: true },
    { id: 5, nome: 'Vizinha Ana', categoria: 'vizinhos', enviado: false },
  ] };
  const r = AL.resumoConvidados(evento);
  assert.equal(r.convites, 5);
  assert.equal(r.pessoas, 6);
  assert.equal(r.confirmados, 4);
  assert.equal(r.adultosConf, 2);
  assert.equal(r.criancasConf, 2);
  eq(plain(r.cobranca), { isento: 1, meia: 1, inteira: 2, semIdade: 0 });
  assert.equal(r.faltaEnviar, 1);
  assert.equal(r.porCategoria.escola, 2);
  const g = evento.convidados;
  eq(AL.filtrarConvidados(g, 'semResposta').map((x) => x.id), [5]);
  eq(AL.filtrarConvidados(g, 'faltaEnviar').map((x) => x.id), [5]);
  eq(AL.filtrarConvidados(g, 'confirmados', 'escola').map((x) => x.id), [2, 3]);
  eq(AL.filtrarConvidados(g, 'todos', 'todas', 'rosa').map((x) => x.id), [1]);
});

test('convite: texto com data por extenso, hora e local', () => {
  const t = AL.textoConvite({ nome: 'Aniversário do Davi', data: '2026-12-20', horario: '16:00', local: 'Salão do prédio' }, 'simples');
  assert.equal(t, 'Oi! Convite: Aniversário do Davi, domingo, 20 de dezembro, às 16h, em Salão do prédio. Confirma pra gente?');
  assert.match(AL.textoConvite({ nome: 'X' }, 'festa'), /data a definir/);
});

test('festa: lista de compras pelo número de adultos e crianças', () => {
  const l = AL.gerarListaEvento({ tipo: 'aniversario-crianca', adultos: 20, criancas: 10, salao: 'medio',
    temas: ['salgados', 'doces', 'bolo', 'bebidas', 'descartaveis', 'decoracao', 'lembrancinhas'] }, [{ nome: 'Pula-pula', secao: 'Outros' }]);
  const q = Object.fromEntries(l.map((i) => [i.nome, i.qtd]));
  assert.equal(q['Salgados (unidades)'], 300); // 20×12 + 10×6
  assert.equal(q['Bolo (kg)'], 3); // 2 + 0,8 → arredonda para 3 (passo de 0,5 kg)
  assert.equal(q['Refrigerante (litros)'], 17); // 12 + 5
  assert.equal(q['Copos descartáveis'], 90);
  assert.equal(q['Balões'], 100);
  assert.equal(q['Chapeuzinhos'], 10);
  assert.equal(q['Pula-pula'], 1); // veio do histórico
  assert.equal(q['Cerveja (latas)'], undefined); // não marcou bebida alcoólica
});

test('festa: mais confirmados recalcula a lista, menos o que foi mudado à mão', () => {
  let l = AL.gerarListaEvento({ tipo: 'churrasco', adultos: 10, criancas: 0, salao: 'pequeno', temas: ['churrasco'] });
  const carne = l.find((i) => i.nome === 'Carne (kg)');
  assert.equal(carne.qtd, 4);
  l = l.map((i) => (i.nome === 'Pão de alho' ? { ...i, qtd: 30, manual: true } : i));
  l = AL.recalcularListaEvento(l, 20, 4, 'pequeno');
  assert.equal(l.find((i) => i.nome === 'Carne (kg)').qtd, 9); // 8 + 0,8 → 9
  assert.equal(l.find((i) => i.nome === 'Pão de alho').qtd, 30);
});
