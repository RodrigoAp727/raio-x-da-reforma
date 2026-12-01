# Raio-X da Reforma

**SaaS multi-tenant para escritórios de contabilidade mostrarem a cada cliente, em português
simples, o impacto da Reforma Tributária** (CBS e IBS a partir de 2027, transição até 2033).

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=fff)
![Node](https://img.shields.io/badge/Node-Express%205-339933?logo=nodedotjs&logoColor=fff)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20Prisma-4169e1?logo=postgresql&logoColor=fff)
![React](https://img.shields.io/badge/React-18%20%2B%20Vite-61dafb?logo=react&logoColor=000)
![Testes](https://img.shields.io/badge/testes-43%20passando-2ea44f)
![Docker](https://img.shields.io/badge/Docker-compose-2496ed?logo=docker&logoColor=fff)

![Painel do escritório e app do cliente](docs/img/hero.png)

## O problema

A partir de 2027 o PIS, a Cofins e o ISS dão lugar à CBS e ao IBS, numa transição que vai até 2033.
Escritórios de contabilidade com centenas de clientes precisam responder a mesma pergunta para cada
um: **"quanto vou pagar a mais (ou a menos) e o que eu faço agora?"**. Fazer isso em planilha,
cliente por cliente, não escala, e o cliente final (um psicólogo, uma clínica) não entende tabela
de alíquota.

## A solução

- **Cliente final** (psicólogo, clínica, advogado…): abre o app no celular e vê, em português
  simples, quanto faturou, quanto pagou de imposto, quanto sobrou e o que muda com a reforma, com
  alertas acionáveis (ex.: contrato de convênio sem cláusula de revisão tributária).
- **Escritório**: vê a carteira inteira num mapa de calor, os clientes de maior impacto, as
  pendências e edita as alíquotas com data de vigência, sem apagar o histórico.

> Estimativas com base nas regras previstas (EC 132/2023 e LC 214/2025). Não substituem a análise do contador.

## Telas

| Painel do escritório | Detalhe do cliente |
| --- | --- |
| ![Painel do escritório com mapa de calor](docs/img/escritorio.png) | ![Detalhe de uma clínica](docs/img/detalhe.png) |
| **Clientes** | **Alíquotas e cronograma versionados** |
| ![Lista de clientes](docs/img/clientes.png) | ![Alíquotas por ano com histórico](docs/img/parametros.png) |

| App do cliente: mês a mês | App do cliente: ano e reforma | Pessoa física |
| --- | --- | --- |
| ![App da clínica](docs/img/app-clinica.png) | ![Projeção até 2033](docs/img/app-reforma.png) | ![App da psicóloga](docs/img/app-ana.png) |

## Arquitetura

```mermaid
flowchart LR
  subgraph Web["apps/web · React + Vite + Tailwind"]
    Cli["App do cliente<br/>mobile first"]
    Esc["Painel do escritório"]
  end
  subgraph API["apps/api · Express 5 + TypeScript"]
    Auth["auth<br/>JWT 15 min + refresh rotativo"]
    Rotas["rotas: clientes, lançamentos,<br/>painéis, alíquotas"]
    Motor["engine/<br/>motor de cálculo puro"]
    Audit["log de auditoria"]
  end
  DB[("PostgreSQL 16<br/>Prisma · 8 modelos")]
  Cli & Esc -- "HTTPS + cookie httpOnly" --> Auth --> Rotas
  Rotas --> Motor
  Rotas --> Audit
  Rotas -- "toda consulta filtrada<br/>pelo escritório do token" --> DB
```

**Destaques de engenharia**

- **Multi-tenant com isolamento testado:** um escritório não vê o outro, o contador só vê os
  clientes atribuídos a ele e o cliente final só vê os próprios dados, com testes de API para cada caso.
- **Motor de cálculo isolado e puro** (sem banco), coberto por 22 testes: transição ano a ano,
  reduções de 60% e 30%, créditos, Simples, nanoempreendedor, setores com regime próprio e reajuste de preço.
- **Parâmetros versionados por vigência:** mudar uma alíquota cria uma nova versão com data de
  início, e os cálculos passados continuam reproduzíveis.
- **Sessão segura:** refresh token rotativo com detecção de reuso (um token reaproveitado derruba
  todas as sessões), rate limit no login, validação com zod e bcrypt.
- **Importação por planilha** com etapa de conferência antes de gravar.

## Como rodar (Docker)

Pré-requisito: Docker Desktop ligado.

```bash
docker compose up --build
```

Abra **http://localhost:8080**. Na primeira subida o banco recebe 12 clientes fictícios com 23 meses
de lançamentos.

| Login | Senha | Perfil |
| --- | --- | --- |
| admin@exemplo.com | Senha@123 | Admin do escritório (vê tudo, edita alíquotas e equipe) |
| contador@exemplo.com | Senha@123 | Contador (vê só os 5 clientes atribuídos a ele) |
| ana@exemplo.com | Senha@123 | Cliente: psicóloga pessoa física |
| clinica@exemplo.com | Senha@123 | Cliente: clínica de TEA com convênios |

**No celular:** com o celular na mesma rede Wi-Fi do computador, abra `http://IP-DO-COMPUTADOR:8080`
(o IP aparece em `ipconfig`). Use as ferramentas de desenvolvedor do navegador (modo celular) para
simular no computador.

Para zerar os dados de exemplo: `docker compose down -v && docker compose up --build`.

## Desenvolvimento (sem Docker para API e front)

```bash
npm install
docker compose up -d db                 # só o PostgreSQL (porta 5433)
cp .env.example apps/api/.env
npm run db:migrate -w apps/api          # cria as tabelas
npm run db:seed -w apps/api             # dados de exemplo
npm run dev:api                          # http://localhost:3333
npm run dev:web                          # http://localhost:5173
```

## Testes

```bash
docker compose up -d db
npm test
```

- **Motor de cálculo** (22 testes): sistema atual, transição 2026–2033, redução de 60% e 30%,
  créditos, Simples no DAS, nanoempreendedor, setores com regime próprio, reajuste de preço,
  nível de impacto, vigência dos parâmetros, CPF/CNPJ (inclusive o CNPJ alfanumérico).
- **API** (16 testes): login, rotação do refresh token, validação, e o **isolamento**: um
  escritório não vê o outro, o contador só vê os clientes dele e o cliente final só vê os próprios dados.
- **Front** (5 testes): formatação brasileira e componentes.

## Como o cálculo funciona

O motor fica isolado em [`apps/api/src/engine`](apps/api/src/engine): funções puras, sem banco.

| | Hoje | A partir de 2027 |
| --- | --- | --- |
| Lucro Presumido | PIS/Cofins 3,65% + ISS | CBS + IBS = faturamento × alíquota × (1 − redução) − créditos, + ISS restante |
| Lucro Real | PIS/Cofins 9,25% com créditos + ISS | idem |
| Simples e MEI | DAS informado | continua no DAS (alerta se mais de 50% das vendas é para empresas) |
| Pessoa física | ISS | até R$ 40,5 mil/ano não paga CBS/IBS (nanoempreendedor); acima, paga |

- **Créditos:** compras de empresas × alíquota cheia; repasses a terapeutas PJ × alíquota reduzida da saúde.
- **Redução:** 60% para saúde e educação (CNAE 85 e 86), 30% para as profissões regulamentadas
  (CNAE 69 e 71), sugerida pelo CNAE e editável por cliente.
- **Cronograma (editável):** 2026 ano de teste (compensado); 2027–2028 CBS cheia e IBS 0,1%;
  2029–2032 ISS cai 10% ao ano e o IBS sobe; 2033 ISS extinto. Alíquota de referência inicial
  estimada em 26,5% (CBS 8,8% + IBS 17,7%).
- **Reajuste de preço:** quanto o preço precisa subir para o resultado ser igual ao do sistema atual.
- **Impacto** (diferença em pontos percentuais do faturamento, no regime pleno de 2033):
  Favorável (cai), Baixo (até 1), Atenção (até 3), Alto (acima de 3).
- **Setores com regime próprio** (financeiro, imobiliário, operadoras de saúde, cooperativas,
  transporte, comércio/indústria): marcados como “a confirmar com o contador”, sem cálculo.

## Segurança e LGPD

- Senhas com bcrypt; access token JWT de 15 minutos em memória; refresh token em cookie httpOnly,
  trocado a cada uso (um token reaproveitado derruba todas as sessões do usuário).
- Limite de 10 tentativas de login a cada 15 minutos por IP.
- Toda entrada validada com zod; toda consulta filtrada pelo escritório do token.
- Log de auditoria de cada alteração (quem, quando, antes e depois).
- Termos de uso com o aviso de que as estimativas não substituem o contador.

## Estrutura

```
apps/api   Node + Express + TypeScript + Prisma (PostgreSQL)
  prisma/            schema, migrações e seed
  src/engine/        motor de cálculo + testes
  src/auth/          tokens e controle de acesso
  src/routes/        auth, clients, entries, dashboard, settings
  src/services/      análise do cliente e importação de planilha
apps/web   React + Vite + TypeScript + Tailwind + Recharts
  src/pages/app/        app do cliente (mobile first)
  src/pages/office/     painel, clientes, lançamentos, alíquotas, equipe
```

## Fases

- [x] **Fase 1:** autenticação e multi-tenant, clientes (manual e planilha), lançamentos, motor de
  cálculo com testes, painel do cliente e do escritório, seed com 12 clientes.
- [ ] **Fase 2:** importação de XMLs de NFS-e, validador de NFS-e (IBSCBS, cTribNac, NBS, cClassTrib),
  relatórios em PDF, PWA instalável.
- [ ] **Fase 3:** alertas automáticos, white label completo (logo), cobrança (Asaas ou Mercado Pago).

---

Feito por **Rodrigo Campos**: dados e sistemas aplicados ao fiscal e tributário, com a vivência da
rotina fiscal de mais de 300 empresas. [LinkedIn](https://www.linkedin.com/in/rodrigo-aparecido-397a0b154/)

Código publicado para avaliação de portfólio. Todos os direitos reservados.
