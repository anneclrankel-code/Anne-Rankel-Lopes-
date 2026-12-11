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
- **Com banco de dados (Supabase)**: com [`config.js`](config.js) preenchido, o app pede login de verdade (e-mail e senha) e guarda tudo na nuvem. Cada conta tem a sua casa, e as regras do banco impedem que uma família veja os dados de outra. O app busca o que mudou a cada 20 segundos e quando você volta para ele.
- **Família**: na tela **Casa**, quem criou a casa toca em "Convidar alguém da família" e manda o código (ex.: `K7P-2QX`) pelo WhatsApp. A pessoa cria a conta e digita o código (no cadastro ou em "Tenho um código de convite"). O código vale 7 dias e para uma pessoa. Quem criou a casa também pode remover alguém, e cada membro pode sair.
- **Versão de demonstração**: na tela de login, "Só quero testar" abre o app sem conta. Os dados ficam só no navegador, e na primeira visita aparecem exemplos.
- Publicado como artefato no Claude, usa a base compartilhada: a família toda vê e marca a mesma lista.
- Na demonstração, a tela de login aceita qualquer e-mail e uma senha de 6 caracteres, e nenhuma senha é salva.

## Ligar ao Supabase

1. No Supabase, rode [`../supabase/estrutura-3-apps.sql`](../supabase/estrutura-3-apps.sql) no **SQL Editor** (pode rodar de novo: não duplica nada).
2. Em **Project Settings → Data API → Exposed schemas**, adicione `allset`.
3. Em **Authentication → URL Configuration**, coloque em **Site URL** o endereço do app: `https://anneclrankel-code.github.io/Anne-Rankel-Lopes-/allset/`. É para lá que vão os links de confirmação de e-mail e de "esqueci minha senha".
4. Preencha [`config.js`](config.js) com a **Project URL** e a **Publishable key** (ou anon). Nunca coloque a chave secreta.

## Arquivos

- [`index.html`](index.html): app, login, tema claro/escuro, cadastro da casa e o módulo Viagens.
- [`nuvem.js`](nuvem.js) e [`config.js`](config.js): login e dados no Supabase (tabela `allset.documentos`, separada por casa).
- [`logica.js`](logica.js): regras sem tela (seções do mercado, orçamento, recorrência, agenda, idades e buffet, quantidades da festa). Testadas em [`../tests/allset.test.mjs`](../tests/allset.test.mjs).
- [`base.js`](base.js): dados de cada módulo, tela inicial e peças de tela comuns.
- [`compras.js`](compras.js), [`tarefas.js`](tarefas.js), [`manutencao.js`](manutencao.js), [`agenda.js`](agenda.js), [`festas.js`](festas.js): um arquivo por módulo.
- [`modulos.css`](modulos.css): estilos dos módulos novos.

## Ainda a definir

Listas por mercado e preço estimado nas compras, cadastro de fornecedores na manutenção, sincronizar com o Google Agenda e avisos.
