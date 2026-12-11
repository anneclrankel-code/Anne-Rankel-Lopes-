-- =====================================================================
--  Estrutura de dados dos 3 apps num único projeto Supabase (plano free)
--  Anne Rankel Lopes · dezembro de 2026
--
--  Um schema por app:      agenda_fabi · salao · allset
--  Controle de acesso:     schema plataforma (não fica exposto na API)
--
--  Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
--  Pode rodar de novo sem problema: nada é duplicado nem apagado.
--  Depois: adicione agenda_fabi, salao e allset em
--  Project Settings → Data API → Exposed schemas (veja o guia).
-- =====================================================================


-- =====================================================================
-- 0. PLATAFORMA · quem pode usar cada app
-- =====================================================================
create schema if not exists plataforma;

create table if not exists plataforma.apps (
  id   text primary key,
  nome text not null
);
insert into plataforma.apps (id, nome) values
  ('agenda_fabi', 'Agenda da Fabi'),
  ('salao',       'Salão em Casa'),
  ('allset',      'AllSet · Viagens')
on conflict (id) do nothing;

-- Lista de quem tem acesso à agenda da Fabi e ao Salão em Casa.
-- (O AllSet não usa esta lista: lá, o acesso é por casa/família.)
create table if not exists plataforma.acessos (
  app_id    text not null references plataforma.apps (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  papel     text not null default 'dono' check (papel in ('dono', 'membro')),
  criado_em timestamptz not null default now(),
  primary key (app_id, user_id)
);
alter table plataforma.acessos enable row level security;  -- sem regras = ninguém lê pela API

-- Responde "este usuário pode usar este app?" (usada nas regras de segurança)
create or replace function plataforma.tem_acesso(p_app text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from plataforma.acessos a
    where a.app_id = p_app and a.user_id = (select auth.uid())
  );
$$;
revoke all on function plataforma.tem_acesso(text) from public;
grant usage on schema plataforma to authenticated;
grant execute on function plataforma.tem_acesso(text) to authenticated;


-- =====================================================================
-- LIMPEZA · tabelas antigas da agenda da Fabi no schema public
-- (criadas pelo supabase/schema.sql da V1, se ele já foi rodado).
-- Elas deixavam qualquer usuário logado ver os dados. A agenda passa
-- a morar no schema agenda_fabi, logo abaixo. ATENÇÃO: apaga os dados antigos.
-- =====================================================================
drop table if exists public.appointments cascade;
drop table if exists public.blocks       cascade;
drop table if exists public.settings     cascade;
drop table if exists public.services     cascade;


-- =====================================================================
-- 1. AGENDA DA FABI · schema agenda_fabi
--    Mesmas tabelas do supabase/schema.sql, agora no próprio schema
-- =====================================================================
create schema if not exists agenda_fabi;

create table if not exists agenda_fabi.services (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  duration_min integer not null check (duration_min > 0),
  price        numeric(10,2),
  color        text,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

create table if not exists agenda_fabi.appointments (
  id            uuid primary key default gen_random_uuid(),
  client_name   text not null,
  client_phone  text,
  service_id    uuid references agenda_fabi.services (id) on delete set null,
  service_name  text not null,
  services      jsonb,
  duration_min  integer not null,
  price         numeric(10,2),
  date          date not null,
  start_time    text not null,        -- "HH:MM"
  end_time      text not null,        -- "HH:MM"
  status        text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  created_on    date not null,
  sent_confirm  boolean not null default false,
  sent_3d       boolean not null default false,
  sent_eve      boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists appointments_date_idx on agenda_fabi.appointments (date);

create table if not exists agenda_fabi.blocks (
  id         uuid primary key default gen_random_uuid(),
  date       date not null,
  start_time text not null,
  end_time   text not null,
  label      text not null default 'Almoço',
  created_at timestamptz not null default now()
);

create table if not exists agenda_fabi.settings (
  id   integer primary key default 1 check (id = 1),
  data jsonb not null
);

alter table agenda_fabi.services     enable row level security;
alter table agenda_fabi.appointments enable row level security;
alter table agenda_fabi.blocks       enable row level security;
alter table agenda_fabi.settings     enable row level security;

drop policy if exists "acesso ao app" on agenda_fabi.services;
drop policy if exists "acesso ao app" on agenda_fabi.appointments;
drop policy if exists "acesso ao app" on agenda_fabi.blocks;
drop policy if exists "acesso ao app" on agenda_fabi.settings;
create policy "acesso ao app" on agenda_fabi.services     for all to authenticated using (plataforma.tem_acesso('agenda_fabi')) with check (plataforma.tem_acesso('agenda_fabi'));
create policy "acesso ao app" on agenda_fabi.appointments for all to authenticated using (plataforma.tem_acesso('agenda_fabi')) with check (plataforma.tem_acesso('agenda_fabi'));
create policy "acesso ao app" on agenda_fabi.blocks       for all to authenticated using (plataforma.tem_acesso('agenda_fabi')) with check (plataforma.tem_acesso('agenda_fabi'));
create policy "acesso ao app" on agenda_fabi.settings     for all to authenticated using (plataforma.tem_acesso('agenda_fabi')) with check (plataforma.tem_acesso('agenda_fabi'));

-- O app pergunta, logo depois do login, se este e-mail pode usar a agenda
create or replace function agenda_fabi.tenho_acesso()
returns boolean language sql stable set search_path = ''
as $$ select plataforma.tem_acesso('agenda_fabi'); $$;

-- Serviços de teste (podem ser editados no app depois)
insert into agenda_fabi.services (name, duration_min, color)
select * from (values
  ('Manutenção de unha', 120, '#1f3a68'),
  ('Pé simples',          40, '#c2577a'),
  ('Mão simples',         40, '#3f8f7a')
) v(name, duration_min, color)
where not exists (select 1 from agenda_fabi.services);


-- =====================================================================
-- 2. SALÃO EM CASA · schema salao
--    Espelha o que o app guarda hoje no celular. Dinheiro em CENTAVOS.
-- =====================================================================
create schema if not exists salao;

create table if not exists salao.services (           -- tabela de preços
  id         text primary key,
  category   text not null default 'Outros',
  name       text not null,
  price      integer not null default 0 check (price >= 0),   -- centavos
  sort_order integer not null default 0
);

create table if not exists salao.visits (             -- atendimentos
  id            text primary key,
  client        text not null,
  date          timestamptz not null,
  items         jsonb not null default '[]',          -- [{name, price, serviceId}]
  adjust        integer not null default 0,           -- centavos (desconto ou acréscimo)
  paid          boolean not null default false,
  method        text check (method in ('pix', 'credito', 'debito', 'dinheiro')),
  paid_at       timestamptz,
  had_assistant boolean not null default false,
  assistant     integer not null default 0,           -- centavos
  usage         jsonb not null default '[]',          -- produtos usados
  deleted       boolean not null default false,
  updated_at    timestamptz not null default now()
);
create index if not exists visits_date_idx on salao.visits (date);

create table if not exists salao.types (              -- tipos de produto
  id         text primary key,
  name       text not null,
  sort_order integer not null default 0
);

create table if not exists salao.subtypes (
  id         text primary key,
  type_id    text not null references salao.types (id) on delete cascade,
  name       text not null,
  fields     jsonb not null default '[]',
  sort_order integer not null default 0
);

create table if not exists salao.products (
  id         text primary key,
  name       text not null,
  type_id    text references salao.types (id) on delete set null,
  subtype_id text references salao.subtypes (id) on delete set null,
  traits     jsonb not null default '[]',
  cost       integer not null default 0,              -- centavos por embalagem
  pack_qty   numeric not null default 0,
  unit       text not null default 'ml'
);

create table if not exists salao.meta (               -- configurações do app
  key   text primary key,
  value jsonb
);

-- O app pergunta, logo depois do login, se este e-mail pode usar o Salão
create or replace function salao.tenho_acesso()
returns boolean language sql stable set search_path = ''
as $$ select plataforma.tem_acesso('salao'); $$;

alter table salao.services enable row level security;
alter table salao.visits   enable row level security;
alter table salao.types    enable row level security;
alter table salao.subtypes enable row level security;
alter table salao.products enable row level security;
alter table salao.meta     enable row level security;

drop policy if exists "acesso ao app" on salao.services;
drop policy if exists "acesso ao app" on salao.visits;
drop policy if exists "acesso ao app" on salao.types;
drop policy if exists "acesso ao app" on salao.subtypes;
drop policy if exists "acesso ao app" on salao.products;
drop policy if exists "acesso ao app" on salao.meta;
create policy "acesso ao app" on salao.services for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));
create policy "acesso ao app" on salao.visits   for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));
create policy "acesso ao app" on salao.types    for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));
create policy "acesso ao app" on salao.subtypes for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));
create policy "acesso ao app" on salao.products for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));
create policy "acesso ao app" on salao.meta     for all to authenticated using (plataforma.tem_acesso('salao')) with check (plataforma.tem_acesso('salao'));


-- =====================================================================
-- 3. ALLSET · schema allset
--    Tenant = casa (família). Cada família só vê as próprias viagens.
-- =====================================================================
create schema if not exists allset;

-- ---------- Listas base (iguais para todas as famílias) ----------
create table if not exists allset.perfis (            -- quem vai: mulher, homem, criança…
  id     text primary key,
  nome   text not null,
  icone  text,
  humano boolean not null default true,
  adulto boolean not null default true,
  ordem  integer not null default 0,
  itens  jsonb not null default '[]'
);

create table if not exists allset.climas (            -- neve, frio, chuva…
  id        text primary key,
  nome      text not null,
  icone     text,
  descricao text,
  ordem     integer not null default 0,
  itens     jsonb not null default '[]'
);

create table if not exists allset.tipos_viagem (      -- praia, resort, urbana… (+ essencial)
  id        text primary key,
  nome      text not null,
  icone     text,
  descricao text,
  ordem     integer not null default 0,
  sempre    boolean not null default false,           -- true = entra em toda viagem
  itens     jsonb not null default '[]'
);

-- ---------- Dados de cada família (tenant) ----------
create table if not exists allset.casas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  criada_por uuid not null default auth.uid() references auth.users (id) on delete cascade,
  criada_em  timestamptz not null default now()
);

create table if not exists allset.membros_casa (
  casa_id uuid not null references allset.casas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel   text not null default 'membro' check (papel in ('dono', 'membro')),
  primary key (casa_id, user_id)
);
create index if not exists membros_casa_user_idx on allset.membros_casa (user_id);

create table if not exists allset.pessoas (           -- cadastro da casa: Anne, Davi, Thor…
  id        uuid primary key default gen_random_uuid(),
  casa_id   uuid not null references allset.casas (id) on delete cascade,
  nome      text not null,
  perfil    text not null references allset.perfis (id),
  criada_em timestamptz not null default now()
);
create index if not exists pessoas_casa_idx on allset.pessoas (casa_id);

create table if not exists allset.viagens (
  id            uuid primary key default gen_random_uuid(),
  casa_id       uuid not null references allset.casas (id) on delete cascade,
  nome          text not null,
  destino       text,
  inicio        date,
  fim           date,
  tipos         text[] not null default '{}',
  clima         text[] not null default '{}',
  modo          text check (modo in ('geral', 'historico', 'ambas')),
  viajantes     jsonb not null default '[]',          -- [{id, perfil, nome, pessoaId}]
  itens         jsonb not null default '[]',          -- [{id, nome, categoria, qtd, levado, quem, origem}]
  criada_em     timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  check (fim is null or inicio is null or fim >= inicio)
);
create index if not exists viagens_casa_idx on allset.viagens (casa_id);

-- ---------- Funções de apoio às regras ----------
create or replace function allset.eh_membro(p_casa uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from allset.membros_casa m where m.casa_id = p_casa and m.user_id = (select auth.uid()));
$$;

create or replace function allset.eh_dono(p_casa uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from allset.membros_casa m where m.casa_id = p_casa and m.user_id = (select auth.uid()) and m.papel = 'dono');
$$;

-- Quem cria a casa vira dono dela automaticamente
create or replace function allset.ao_criar_casa()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into allset.membros_casa (casa_id, user_id, papel)
  values (new.id, new.criada_por, 'dono')
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists casa_dono on allset.casas;
create trigger casa_dono after insert on allset.casas
  for each row execute function allset.ao_criar_casa();

-- Data de atualização das viagens
create or replace function allset.marcar_atualizacao()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.atualizada_em := now();
  return new;
end;
$$;
drop trigger if exists viagem_atualizada on allset.viagens;
create trigger viagem_atualizada before update on allset.viagens
  for each row execute function allset.marcar_atualizacao();

revoke all on function allset.eh_membro(uuid), allset.eh_dono(uuid), allset.ao_criar_casa() from public;
grant execute on function allset.eh_membro(uuid), allset.eh_dono(uuid) to authenticated;

-- ---------- Regras de segurança (RLS) ----------
alter table allset.perfis       enable row level security;
alter table allset.climas       enable row level security;
alter table allset.tipos_viagem enable row level security;
alter table allset.casas        enable row level security;
alter table allset.membros_casa enable row level security;
alter table allset.pessoas      enable row level security;
alter table allset.viagens      enable row level security;

-- Listas base: qualquer pessoa logada lê; só você edita, pelo painel
drop policy if exists "ler listas base" on allset.perfis;
drop policy if exists "ler listas base" on allset.climas;
drop policy if exists "ler listas base" on allset.tipos_viagem;
create policy "ler listas base" on allset.perfis       for select to authenticated using (true);
create policy "ler listas base" on allset.climas       for select to authenticated using (true);
create policy "ler listas base" on allset.tipos_viagem for select to authenticated using (true);

-- Casas
drop policy if exists "ver minhas casas"   on allset.casas;
drop policy if exists "criar casa"         on allset.casas;
drop policy if exists "dono edita a casa"  on allset.casas;
drop policy if exists "dono apaga a casa"  on allset.casas;
create policy "ver minhas casas"  on allset.casas for select to authenticated using (allset.eh_membro(id) or criada_por = (select auth.uid()));
create policy "criar casa"        on allset.casas for insert to authenticated with check (criada_por = (select auth.uid()));
create policy "dono edita a casa" on allset.casas for update to authenticated using (allset.eh_dono(id)) with check (allset.eh_dono(id));
create policy "dono apaga a casa" on allset.casas for delete to authenticated using (allset.eh_dono(id));

-- Membros: a família vê quem participa; só o dono convida ou remove
drop policy if exists "ver membros"      on allset.membros_casa;
drop policy if exists "dono adiciona"    on allset.membros_casa;
drop policy if exists "dono remove"      on allset.membros_casa;
create policy "ver membros"   on allset.membros_casa for select to authenticated using (allset.eh_membro(casa_id));
create policy "dono adiciona" on allset.membros_casa for insert to authenticated with check (allset.eh_dono(casa_id));
create policy "dono remove"   on allset.membros_casa for delete to authenticated using (allset.eh_dono(casa_id) or user_id = (select auth.uid()));

-- Pessoas e viagens: só quem é da casa
drop policy if exists "membros da casa" on allset.pessoas;
drop policy if exists "membros da casa" on allset.viagens;
create policy "membros da casa" on allset.pessoas for all to authenticated using (allset.eh_membro(casa_id)) with check (allset.eh_membro(casa_id));
create policy "membros da casa" on allset.viagens for all to authenticated using (allset.eh_membro(casa_id)) with check (allset.eh_membro(casa_id));

-- ---------- Listas base iniciais (as mesmas do app hoje) ----------
insert into allset.perfis (id, nome, icone, humano, adulto, ordem, itens) values
  ('mulher', 'Mulher', '👩', true, true, 0, '[{"nome": "Documento com foto (RG ou CNH)", "categoria": "Documentos", "qtd": 1}, {"nome": "Celular e carregador", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Fone de ouvido", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Blusa ou camiseta", "categoria": "Roupas", "porDia": 1}, {"nome": "Calcinha", "categoria": "Roupas", "porDia": 1, "extra": 1}, {"nome": "Sutiã", "categoria": "Roupas", "porDia": 0.35}, {"nome": "Meias", "categoria": "Roupas", "porDia": 1}, {"nome": "Calça, saia ou bermuda", "categoria": "Roupas", "porDia": 0.5}, {"nome": "Vestido ou roupa para sair", "categoria": "Roupas", "qtd": 1}, {"nome": "Pijama", "categoria": "Roupas", "qtd": 1}, {"nome": "Tênis ou sapatilha", "categoria": "Calçados", "qtd": 1}, {"nome": "Escova de dente", "categoria": "Higiene", "qtd": 1}, {"nome": "Desodorante", "categoria": "Higiene", "qtd": 1}, {"nome": "Escova de cabelo e elásticos", "categoria": "Higiene", "qtd": 1}, {"nome": "Absorventes", "categoria": "Higiene", "qtd": 1}, {"nome": "Óleo ou hidratante corporal", "categoria": "Higiene", "qtd": 1}, {"nome": "Maquiagem e demaquilante", "categoria": "Higiene", "qtd": 1}, {"nome": "Remédios de uso pessoal", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('homem', 'Homem', '👨', true, true, 1, '[{"nome": "Documento com foto (RG ou CNH)", "categoria": "Documentos", "qtd": 1}, {"nome": "Celular e carregador", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Fone de ouvido", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Camiseta", "categoria": "Roupas", "porDia": 1}, {"nome": "Cueca", "categoria": "Roupas", "porDia": 1, "extra": 1}, {"nome": "Meias", "categoria": "Roupas", "porDia": 1}, {"nome": "Calça ou bermuda", "categoria": "Roupas", "porDia": 0.5}, {"nome": "Camisa para sair", "categoria": "Roupas", "qtd": 1}, {"nome": "Pijama", "categoria": "Roupas", "qtd": 1}, {"nome": "Tênis", "categoria": "Calçados", "qtd": 1}, {"nome": "Escova de dente", "categoria": "Higiene", "qtd": 1}, {"nome": "Desodorante", "categoria": "Higiene", "qtd": 1}, {"nome": "Barbeador ou lâmina", "categoria": "Higiene", "qtd": 1}, {"nome": "Pente", "categoria": "Higiene", "qtd": 1}, {"nome": "Remédios de uso pessoal", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('crianca', 'Criança', '🧒', true, false, 2, '[{"nome": "Documento (RG ou certidão)", "categoria": "Documentos", "qtd": 1}, {"nome": "Carteira de vacinação", "categoria": "Documentos", "qtd": 1}, {"nome": "Camiseta", "categoria": "Roupas", "porDia": 1}, {"nome": "Roupa íntima", "categoria": "Roupas", "porDia": 1, "extra": 1}, {"nome": "Meias", "categoria": "Roupas", "porDia": 1}, {"nome": "Bermuda ou calça", "categoria": "Roupas", "porDia": 0.5}, {"nome": "Roupa extra (para imprevistos)", "categoria": "Roupas", "qtd": 2}, {"nome": "Pijama", "categoria": "Roupas", "qtd": 2}, {"nome": "Tênis", "categoria": "Calçados", "qtd": 1}, {"nome": "Escova de dente infantil", "categoria": "Higiene", "qtd": 1}, {"nome": "Garrafinha de água", "categoria": "Alimentação", "qtd": 1}, {"nome": "Lanches para o caminho", "categoria": "Alimentação", "qtd": 1}, {"nome": "Brinquedo ou livro favorito", "categoria": "Acessórios", "qtd": 1}, {"nome": "Remédios infantis", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('bebe', 'Bebê', '👶', true, false, 3, '[{"nome": "Certidão de nascimento", "categoria": "Documentos", "qtd": 1}, {"nome": "Carteira de vacinação", "categoria": "Documentos", "qtd": 1}, {"nome": "Body", "categoria": "Roupas", "porDia": 2}, {"nome": "Calça ou mijão", "categoria": "Roupas", "porDia": 1}, {"nome": "Meias", "categoria": "Roupas", "porDia": 1}, {"nome": "Macacão ou pijama", "categoria": "Roupas", "porDia": 1}, {"nome": "Manta", "categoria": "Acessórios", "qtd": 1}, {"nome": "Fraldas", "categoria": "Higiene", "porDia": 6}, {"nome": "Lenço umedecido", "categoria": "Higiene", "qtd": 2}, {"nome": "Pomada para assaduras", "categoria": "Higiene", "qtd": 1}, {"nome": "Trocador portátil", "categoria": "Higiene", "qtd": 1}, {"nome": "Mamadeira", "categoria": "Alimentação", "qtd": 2}, {"nome": "Fórmula ou papinha (se usar)", "categoria": "Alimentação", "qtd": 1}, {"nome": "Babador", "categoria": "Alimentação", "qtd": 3}, {"nome": "Chupeta", "categoria": "Acessórios", "qtd": 2}, {"nome": "Mordedor ou brinquedo", "categoria": "Acessórios", "qtd": 1}, {"nome": "Carrinho ou sling", "categoria": "Acessórios", "qtd": 1}, {"nome": "Remédios infantis e termômetro", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('cachorro', 'Cachorro', '🐶', false, false, 4, '[{"nome": "Carteira de vacinação", "categoria": "Documentos", "qtd": 1}, {"nome": "Ração (porções)", "categoria": "Alimentação", "porDia": 2}, {"nome": "Petiscos", "categoria": "Alimentação", "qtd": 1}, {"nome": "Potes de água e comida", "categoria": "Pet", "qtd": 1}, {"nome": "Coleira, guia e plaquinha de identificação", "categoria": "Pet", "qtd": 1}, {"nome": "Saquinhos higiênicos", "categoria": "Pet", "qtd": 1}, {"nome": "Caminha ou manta", "categoria": "Pet", "qtd": 1}, {"nome": "Brinquedo", "categoria": "Pet", "qtd": 1}, {"nome": "Toalha do pet", "categoria": "Pet", "qtd": 1}, {"nome": "Cinto de segurança ou caixa de transporte", "categoria": "Pet", "qtd": 1}, {"nome": "Remédios e antipulgas", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('gato', 'Gato', '🐱', false, false, 5, '[{"nome": "Carteira de vacinação", "categoria": "Documentos", "qtd": 1}, {"nome": "Ração (porções)", "categoria": "Alimentação", "porDia": 2}, {"nome": "Sachês ou petiscos", "categoria": "Alimentação", "qtd": 1}, {"nome": "Potes de água e comida", "categoria": "Pet", "qtd": 1}, {"nome": "Caixa de transporte", "categoria": "Pet", "qtd": 1}, {"nome": "Caixa de areia portátil", "categoria": "Pet", "qtd": 1}, {"nome": "Areia sanitária", "categoria": "Pet", "qtd": 1}, {"nome": "Pá de areia", "categoria": "Pet", "qtd": 1}, {"nome": "Manta com cheiro de casa", "categoria": "Pet", "qtd": 1}, {"nome": "Brinquedo", "categoria": "Pet", "qtd": 1}, {"nome": "Remédios e antipulgas", "categoria": "Saúde", "qtd": 1}]'::jsonb)
on conflict (id) do nothing;

insert into allset.climas (id, nome, icone, descricao, ordem, itens) values
  ('neve', 'Neve', '☃️', 'Abaixo de 0 °C', 0, '[{"nome": "Casaco impermeável", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Segunda pele", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Blusa de frio", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Calça térmica ou impermeável", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Meia térmica", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Gorro", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Cachecol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Luvas impermeáveis", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Bota impermeável", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Óculos de sol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Hidratante labial", "categoria": "Higiene", "qtd": 1}, {"nome": "Hidratante corporal", "categoria": "Higiene", "qtd": 1}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Roupinha ou manta extra para o pet", "categoria": "Pet", "pet": true, "qtd": 1}]'::jsonb),
  ('frio', 'Frio', '❄️', 'Até uns 15 °C', 1, '[{"nome": "Casaco pesado", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Blusa de frio", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Segunda pele", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Meia grossa", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Gorro", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Cachecol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Luvas", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Bota", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Hidratante labial", "categoria": "Higiene", "qtd": 1}, {"nome": "Hidratante corporal", "categoria": "Higiene", "qtd": 1}, {"nome": "Roupinha ou manta extra para o pet", "categoria": "Pet", "pet": true, "qtd": 1}]'::jsonb),
  ('chuva', 'Chuva', '🌧️', 'Combina com outro clima', 2, '[{"nome": "Capa ou jaqueta impermeável", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Calçado que pode molhar", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Meias extras", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Guarda-chuva", "categoria": "Acessórios", "qtd": 2}, {"nome": "Saco plástico para roupa molhada", "categoria": "Acessórios", "qtd": 1}, {"nome": "Toalha extra para o pet", "categoria": "Pet", "pet": true, "qtd": 1}]'::jsonb),
  ('ameno', 'Ameno', '⛅', 'Entre 15 e 24 °C', 3, '[{"nome": "Casaco leve ou jaqueta", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Blusa de manga longa", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Guarda-chuva pequeno", "categoria": "Acessórios", "qtd": 1}]'::jsonb),
  ('quente', 'Quente', '☀️', 'Entre 25 e 32 °C', 4, '[{"nome": "Blusa leve para a noite", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Chapéu ou boné", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Óculos de sol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Garrafa de água", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}]'::jsonb),
  ('muito-quente', 'Muito quente', '🔥', 'Acima de 32 °C', 5, '[{"nome": "Camiseta extra para trocar no dia", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Blusa leve para a noite ou ar-condicionado", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Chapéu ou boné", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Óculos de sol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Garrafa de água", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Pós-sol", "categoria": "Saúde", "qtd": 1}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}, {"nome": "Soro ou sais de reidratação", "categoria": "Saúde", "qtd": 1}, {"nome": "Leque ou ventilador portátil", "categoria": "Acessórios", "qtd": 1}, {"nome": "Pote portátil e água extra para o pet", "categoria": "Pet", "pet": true, "qtd": 1}]'::jsonb)
on conflict (id) do nothing;

insert into allset.tipos_viagem (id, nome, icone, descricao, ordem, sempre, itens) values
  ('essencial', 'Essencial', '🧳', 'Itens do grupo, em toda viagem', 0, true, '[{"nome": "Cartão e um pouco de dinheiro", "categoria": "Documentos", "qtd": 1}, {"nome": "Carregador extra ou power bank", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Pasta de dente", "categoria": "Higiene", "qtd": 1}, {"nome": "Shampoo, condicionador e sabonete", "categoria": "Higiene", "qtd": 1}, {"nome": "Kit farmácia (analgésico, curativo, antialérgico)", "categoria": "Saúde", "qtd": 1}, {"nome": "Sacola para roupa suja", "categoria": "Acessórios", "qtd": 1}, {"nome": "Desligar o registro do gás", "categoria": "Antes de sair", "qtd": 1}, {"nome": "Tirar o lixo", "categoria": "Antes de sair", "qtd": 1}, {"nome": "Fechar janelas e trancar portas", "categoria": "Antes de sair", "qtd": 1}, {"nome": "Tirar aparelhos da tomada", "categoria": "Antes de sair", "qtd": 1}, {"nome": "Pedir para alguém regar as plantas", "categoria": "Antes de sair", "qtd": 1}]'::jsonb),
  ('praia', 'Praia', '🏖️', 'Sol, mar e calor', 1, false, '[{"nome": "Roupa de banho", "categoria": "Roupas", "qtd": 2, "porPessoa": true}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "qtd": 1, "porPessoa": true}, {"nome": "Chapéu ou boné", "categoria": "Acessórios", "qtd": 1, "porPessoa": true}, {"nome": "Óculos de sol", "categoria": "Acessórios", "qtd": 1, "porPessoa": true}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Pós-sol", "categoria": "Saúde", "qtd": 1}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}, {"nome": "Canga ou toalha de praia", "categoria": "Acessórios", "qtd": 2}, {"nome": "Bolsa térmica", "categoria": "Acessórios", "qtd": 1}]'::jsonb),
  ('campo', 'Campo e trilha', '⛺', 'Sítio, camping, natureza', 4, false, '[{"nome": "Tênis de trilha ou bota", "categoria": "Calçados", "qtd": 1, "porPessoa": true}, {"nome": "Capa de chuva", "categoria": "Roupas", "qtd": 1, "porPessoa": true}, {"nome": "Garrafa de água", "categoria": "Acessórios", "qtd": 1, "porPessoa": true}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}, {"nome": "Kit de primeiros socorros", "categoria": "Saúde", "qtd": 1}, {"nome": "Lanterna", "categoria": "Acessórios", "qtd": 1}, {"nome": "Mochila pequena", "categoria": "Acessórios", "qtd": 1}, {"nome": "Saco de dormir", "categoria": "Acessórios", "qtd": 1, "porPessoa": true}]'::jsonb),
  ('trabalho', 'Trabalho', '💼', 'Reuniões e eventos', 5, false, '[{"nome": "Notebook e carregador", "categoria": "Trabalho", "qtd": 1}, {"nome": "Adaptador HDMI / USB-C", "categoria": "Trabalho", "qtd": 1}, {"nome": "Crachá e documentos da empresa", "categoria": "Trabalho", "qtd": 1}, {"nome": "Bloco de notas e caneta", "categoria": "Trabalho", "qtd": 1}, {"nome": "Roupa social", "categoria": "Roupas", "porDia": 1, "porPessoa": true, "soAdulto": true}, {"nome": "Sapato social", "categoria": "Calçados", "qtd": 1, "porPessoa": true, "soAdulto": true}]'::jsonb),
  ('internacional', 'Internacional', '✈️', 'Fora do Brasil', 6, false, '[{"nome": "Passaporte", "categoria": "Documentos", "qtd": 1, "porPessoa": true}, {"nome": "Visto (se necessário)", "categoria": "Documentos", "qtd": 1, "porPessoa": true}, {"nome": "Seguro viagem", "categoria": "Documentos", "qtd": 1}, {"nome": "Cópias dos documentos", "categoria": "Documentos", "qtd": 1}, {"nome": "Comprovantes de hospedagem e passagem", "categoria": "Documentos", "qtd": 1}, {"nome": "Cartão internacional ou moeda local", "categoria": "Documentos", "qtd": 1}, {"nome": "Adaptador de tomada", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Chip ou eSIM internacional", "categoria": "Eletrônicos", "qtd": 1}]'::jsonb),
  ('resort', 'Resort na praia', '🏝️', 'Piscina e praia', 2, false, '[{"nome": "Roupa de banho", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5, "extra": 1}, {"nome": "Saída de praia ou bermuda leve", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Roupa para o jantar", "categoria": "Roupas", "porPessoa": true, "porDia": 0.5}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Chapéu ou boné", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Óculos de sol", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Óculos de natação", "categoria": "Acessórios", "porPessoa": true, "soCrianca": true, "qtd": 1}, {"nome": "Boia ou colete infantil", "categoria": "Acessórios", "porPessoa": true, "soCrianca": true, "qtd": 1}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Pós-sol", "categoria": "Saúde", "qtd": 1}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}, {"nome": "Bolsa de praia", "categoria": "Acessórios", "qtd": 1}, {"nome": "Saco impermeável para roupa molhada", "categoria": "Acessórios", "qtd": 1}, {"nome": "Capa à prova d''água para o celular", "categoria": "Eletrônicos", "qtd": 1}]'::jsonb),
  ('hotel-fazenda', 'Hotel fazenda', '🐴', 'Piscina e natureza', 3, false, '[{"nome": "Roupa de banho", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Calça comprida para cavalgada e trilha", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Blusa leve para a noite", "categoria": "Roupas", "porPessoa": true, "qtd": 1}, {"nome": "Tênis ou bota que pode sujar", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Chapéu ou boné", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Boia ou colete infantil", "categoria": "Acessórios", "porPessoa": true, "soCrianca": true, "qtd": 1}, {"nome": "Roupa extra para brincar ao ar livre", "categoria": "Roupas", "porPessoa": true, "qtd": 2, "soCrianca": true}, {"nome": "Protetor solar", "categoria": "Saúde", "qtd": 1}, {"nome": "Repelente", "categoria": "Saúde", "qtd": 1}, {"nome": "Pomada para picada de inseto", "categoria": "Saúde", "qtd": 1}, {"nome": "Lanterna", "categoria": "Acessórios", "qtd": 1}, {"nome": "Saco para roupa molhada ou suja", "categoria": "Acessórios", "qtd": 1}]'::jsonb),
  ('urbana', 'Urbana', '🏙️', 'Cidade, passeios e restaurantes', 7, false, '[{"nome": "Tênis confortável para caminhar", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Roupa para sair à noite", "categoria": "Roupas", "porPessoa": true, "qtd": 2, "soAdulto": true}, {"nome": "Garrafa de água", "categoria": "Acessórios", "porPessoa": true, "qtd": 1}, {"nome": "Mochila ou bolsa pequena de passeio", "categoria": "Acessórios", "porPessoa": true, "soAdulto": true, "qtd": 1}, {"nome": "Carregador extra ou power bank", "categoria": "Eletrônicos", "qtd": 1}, {"nome": "Guarda-chuva pequeno", "categoria": "Acessórios", "qtd": 1}, {"nome": "Ingressos e reservas (no celular ou impressos)", "categoria": "Documentos", "qtd": 1}, {"nome": "Cartão de transporte ou app de mobilidade", "categoria": "Documentos", "qtd": 1}, {"nome": "Cadeado para a mala", "categoria": "Acessórios", "qtd": 1}]'::jsonb),
  ('casa-parente', 'Casa de parente', '🏡', 'Visita à família', 8, false, '[{"nome": "Roupa confortável para ficar em casa", "categoria": "Roupas", "porPessoa": true, "qtd": 2}, {"nome": "Chinelo ou sandália", "categoria": "Calçados", "porPessoa": true, "qtd": 1}, {"nome": "Toalha de banho (confirmar com o anfitrião)", "categoria": "Higiene", "porPessoa": true, "qtd": 1}, {"nome": "Brinquedos para brincar com os primos", "categoria": "Acessórios", "porPessoa": true, "soCrianca": true, "qtd": 1}, {"nome": "Roupa de cama (confirmar com o anfitrião)", "categoria": "Acessórios", "qtd": 1}, {"nome": "Presente ou lembrança para os anfitriões", "categoria": "Outros", "qtd": 1}, {"nome": "Algo para compartilhar (doce, bebida)", "categoria": "Outros", "qtd": 1}, {"nome": "Jogos para a família", "categoria": "Acessórios", "qtd": 1}]'::jsonb)
on conflict (id) do nothing;


-- ---------- Dados de todos os módulos do app (viagens, compras, tarefas, festas…) ----------
-- Cada registro é um "documento" do app, guardado como JSON dentro da casa.
create table if not exists allset.documentos (
  casa_id        uuid not null references allset.casas (id) on delete cascade,
  colecao        text not null check (colecao ~ '^[a-z][A-Za-z0-9_-]{0,39}$'),
  doc_id         text not null check (length(doc_id) between 1 and 120),
  dados          jsonb not null default '{}'::jsonb check (pg_column_size(dados) < 1000000),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (casa_id, colecao, doc_id)
);
create index if not exists documentos_atualizacao_idx on allset.documentos (casa_id, atualizado_em);

create or replace function allset.marcar_documento()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.atualizado_em  := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;
drop trigger if exists documento_atualizado on allset.documentos;
create trigger documento_atualizado before insert or update on allset.documentos
  for each row execute function allset.marcar_documento();

alter table allset.documentos enable row level security;
drop policy if exists "membros da casa" on allset.documentos;
create policy "membros da casa" on allset.documentos for all to authenticated
  using (allset.eh_membro(casa_id)) with check (allset.eh_membro(casa_id));

-- ---------- Família: convites com código ----------
-- O dono da casa gera um código; quem entra com ele passa a ver e editar os mesmos dados.
alter table allset.membros_casa add column if not exists entrou_em timestamptz not null default now();

create table if not exists allset.convites (
  codigo     text primary key,
  casa_id    uuid not null references allset.casas (id) on delete cascade,
  criado_por uuid not null default auth.uid() references auth.users (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null default now() + interval '7 days',
  usado_por  uuid references auth.users (id) on delete set null,
  usado_em   timestamptz
);
alter table allset.convites enable row level security;
drop policy if exists "dono vê os convites" on allset.convites;
create policy "dono vê os convites" on allset.convites for select to authenticated using (allset.eh_dono(casa_id));
-- (convites só são criados e usados pelas funções abaixo)

create or replace function allset.criar_convite(p_casa uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_codigo text;
begin
  if not allset.eh_dono(p_casa) then
    raise exception 'Só quem criou a casa pode convidar.' using errcode = '42501';
  end if;
  delete from allset.convites where casa_id = p_casa and (usado_em is not null or expira_em < now());
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_codigo from generate_series(1, 6);
    insert into allset.convites (codigo, casa_id) values (v_codigo, p_casa) on conflict do nothing;
    exit when found;
  end loop;
  return v_codigo;
end;
$$;

create or replace function allset.entrar_com_convite(p_codigo text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_conv allset.convites; v_cod text;
begin
  if v_uid is null then raise exception 'Faça login para usar o convite.' using errcode = '42501'; end if;
  v_cod := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  select * into v_conv from allset.convites where codigo = v_cod for update;
  if not found or v_conv.usado_em is not null or v_conv.expira_em < now() then
    raise exception 'Código inválido ou vencido. Peça um novo convite.' using errcode = 'P0001';
  end if;
  insert into allset.membros_casa (casa_id, user_id, papel) values (v_conv.casa_id, v_uid, 'membro')
    on conflict (casa_id, user_id) do update set entrou_em = now();
  update allset.convites set usado_por = v_uid, usado_em = now() where codigo = v_cod;
  -- a casa vazia que a pessoa criou sozinha ao entrar pela primeira vez não serve mais
  delete from allset.casas k
   where k.criada_por = v_uid and k.id <> v_conv.casa_id
     and not exists (select 1 from allset.documentos d where d.casa_id = k.id)
     and not exists (select 1 from allset.membros_casa m where m.casa_id = k.id and m.user_id <> v_uid);
  return v_conv.casa_id;
end;
$$;

create or replace function allset.membros_da_casa(p_casa uuid)
returns table (user_id uuid, nome text, email text, papel text, entrou_em timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not allset.eh_membro(p_casa) then raise exception 'Sem acesso a esta casa.' using errcode = '42501'; end if;
  return query
    select m.user_id, coalesce(u.raw_user_meta_data ->> 'nome', '')::text, u.email::text, m.papel, m.entrou_em
      from allset.membros_casa m join auth.users u on u.id = m.user_id
     where m.casa_id = p_casa
     order by (m.papel = 'dono') desc, m.entrou_em;
end;
$$;

create or replace function allset.remover_membro(p_casa uuid, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from allset.membros_casa where casa_id = p_casa and user_id = p_user and papel = 'dono') then
    raise exception 'Quem criou a casa não pode ser removido.' using errcode = '42501';
  end if;
  if p_user <> auth.uid() and not allset.eh_dono(p_casa) then
    raise exception 'Só quem criou a casa pode remover alguém.' using errcode = '42501';
  end if;
  delete from allset.membros_casa where casa_id = p_casa and user_id = p_user;
end;
$$;

revoke all on function allset.criar_convite(uuid), allset.entrar_com_convite(text),
  allset.membros_da_casa(uuid), allset.remover_membro(uuid, uuid) from public;
grant execute on function allset.criar_convite(uuid), allset.entrar_com_convite(text),
  allset.membros_da_casa(uuid), allset.remover_membro(uuid, uuid) to authenticated;

-- =====================================================================
-- 4. PERMISSÕES DA API (necessárias para schemas próprios)
--    Visitantes sem login (anon) só alcançam o schema; as tabelas não.
-- =====================================================================
grant usage on schema agenda_fabi, salao, allset to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema agenda_fabi, salao, allset to authenticated, service_role;
grant usage, select on all sequences in schema agenda_fabi, salao, allset to authenticated, service_role;
revoke all on function agenda_fabi.tenho_acesso(), salao.tenho_acesso() from public;
grant execute on function agenda_fabi.tenho_acesso(), salao.tenho_acesso() to authenticated, service_role;

alter default privileges for role postgres in schema agenda_fabi, salao, allset
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges for role postgres in schema agenda_fabi, salao, allset
  grant usage, select on sequences to authenticated, service_role;


-- =====================================================================
-- 5. DAR ACESSO A ALGUÉM (rode depois de criar o usuário em Authentication)
--    Troque o e-mail e tire os "--" do começo da linha que quiser usar.
-- =====================================================================
-- insert into plataforma.acessos (app_id, user_id)
--   select 'agenda_fabi', id from auth.users where email = 'email-da-fabi@exemplo.com'
-- on conflict do nothing;
--
-- insert into plataforma.acessos (app_id, user_id)
--   select 'salao', id from auth.users where email = 'email-da-cabeleireira@exemplo.com'
-- on conflict do nothing;
--
-- No AllSet não precisa: cada pessoa cria a própria casa ao entrar no app.
