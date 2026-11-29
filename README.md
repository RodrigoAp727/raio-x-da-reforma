# Raio-X da Reforma

Site e app para escritórios de contabilidade e os clientes deles acompanharem os impostos com a
**Reforma Tributária** (CBS e IBS a partir de 2027, transição até 2033).

- **Cliente final** (psicólogo, clínica, advogado…): abre o app e vê, em português simples,
  quanto faturou, quanto pagou de imposto, quanto sobrou e o que muda com a reforma.
- **Escritório**: vê a carteira inteira num mapa de calor, os clientes de maior impacto, as
  pendências e edita as alíquotas com data de vigência.

> Estimativas com base nas regras previstas (EC 132/2023 e LC 214/2025). Não substituem a análise do contador.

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
