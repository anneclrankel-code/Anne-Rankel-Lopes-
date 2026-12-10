# AllSet · Casa organizada 🏠

Organizador doméstico da família, feito no curso **AI Builder**. A V2 junta tudo num lugar só:

| Módulo | O que faz |
|---|---|
| 🧳 **Viagens** | Monta a mala da família em 7 perguntas, com uma checklist por pessoa (V1). |
| 🛒 **Lista de compras** | Itens com quantidade, separados por seção do mercado, marcar como comprado, sugestões do que você costuma comprar. |
| ✅ **Tarefas** | Grupos criados por você (Trabalho, Casa, Filho…) com contagem de feitas, responsável, prazo e repetição diária, semanal ou mensal. O grupo recolhe quando fica completo. |
| 🔧 **Manutenção** | Problemas, reparos e melhorias com urgência, prioridade, custo e status. Com o orçamento do mês, mostra o que cabe agora e o que pode aguardar. |
| 📅 **Agenda** | Dia, semana e mês. Uma cor por pessoa. Mostra também viagens, prazos de tarefas, manutenção agendada e festas. |
| 👥 **Convidados** | Lista por festa, com categorias, idade no dia do evento, faixa etária, acompanhantes, regras do buffet (não paga / meia / inteira), convite enviado, recebido e presença. Gera o convite em texto ou imagem para mandar no WhatsApp. |
| 🎉 **Compras de festa** | Perguntas (tipo de festa, quantas pessoas, tamanho do espaço, o que vai ter) e uma lista sugerida, com decoração. Usa os confirmados da lista de convidados e o que você acrescentou nas outras festas. |

- Funciona no navegador do celular ou do computador, sem instalar nada e sem usar IA (nenhum token gasto).
- **Versão de demonstração**: os dados ficam salvos só no navegador de quem usa. Na primeira visita aparecem exemplos, que podem ser apagados.
- Publicado como artefato no Claude, usa a base compartilhada: a família toda vê e marca a mesma lista.
- A tela de login é apenas demonstrativa: aceita qualquer e-mail e uma senha de 6 caracteres, e nenhuma senha é salva.

## Arquivos

- [`index.html`](index.html): app, login, tema claro/escuro, cadastro da casa e o módulo Viagens.
- [`logica.js`](logica.js): regras sem tela (seções do mercado, orçamento, recorrência, agenda, idades e buffet, quantidades da festa). Testadas em [`../tests/allset.test.mjs`](../tests/allset.test.mjs).
- [`base.js`](base.js): dados de cada módulo, tela inicial e peças de tela comuns.
- [`compras.js`](compras.js), [`tarefas.js`](tarefas.js), [`manutencao.js`](manutencao.js), [`agenda.js`](agenda.js), [`festas.js`](festas.js): um arquivo por módulo.
- [`modulos.css`](modulos.css): estilos dos módulos novos.

## Ainda a definir

Listas por mercado e preço estimado nas compras, cadastro de fornecedores na manutenção, sincronizar com o Google Agenda e avisos.
