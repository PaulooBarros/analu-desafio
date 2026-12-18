# PROMPTS.md — roteiro de sessões no Claude Code

Cole um prompt por vez. Só passe para o próximo com testes verdes e commits feitos.
Ordem: **setup → back → front → integração → README**. O back vem primeiro porque define os
tipos compartilhados.

Legenda: 🟢 básico · 🟡 bônus · 🔴 hard core

---

## 0. Setup 🟢

```
Leia o CLAUDE.md inteiro. Crie o monorepo com Bun workspaces + Turborepo:
apps/api (Bun + Hono), apps/web (Next.js App Router + Tailwind + TypeScript strict),
packages/shared (TS puro, testado com bun test).
Configure: tsconfig base, ESLint + Prettier, scripts no turbo (dev, build, test, lint, typecheck),
docker-compose.yml com Postgres 16, .gitignore, .editorconfig, e um GitHub Actions que roda
lint + typecheck + testes em todo push.
Crie docs/decisoes.md vazio com um cabeçalho e um README.md esqueleto.
Não implemente regra nenhuma ainda. Faça commits separados por passo.
```

---

## BACK — Motor de disponibilidade

### B1. Tipos e regras puras (testes primeiro) 🟢

```
Em packages/shared, crie os tipos do domínio descritos no CLAUDE.md e o motor de disponibilidade
como funções puras com Luxon:

- checkSlot(input) → { ok: true } | { ok: false, reason: string }
  aplicando as 4 regras NA ORDEM do CLAUDE.md
- getAvailability({ clinic, professional, appointments, service?, from, to, now })
  → slots livres agrupados por dia ("YYYY-MM-DD" no fuso da clínica), cada slot com
  start/end em ISO com offset da clínica. Passo dos slots = duração do serviço (ou padrão).

Escreva os testes ANTES, com now fixo, cobrindo no mínimo:
- consulta que começa dentro do expediente e termina depois dele (não é livre)
- intervalo de almoço (12:00–14:00) e consulta que encosta nas bordas [início, fim)
- domingo sem atendimento
- bloqueio de dia inteiro da clínica (Carnaval, vários dias) e do profissional (férias)
- bloqueio de meio período (14:00–16:00) afetando só aquele trecho
- consulta cancelada liberando o horário; consulta confirmada ocupando
- antecedência mínima (exatamente no limite e 1 min antes) e horizonte (último dia e o seguinte)
- motivo correto quando várias regras falham (vale a primeira)
Testes com nomes em português que contam a regra ("não oferece slot que termina depois do expediente").
Rode, commite, atualize docs/decisoes.md (intervalo semiaberto, ordem dos motivos, passo dos slots).
```

### B2. Banco, schema e seed 🟢

```
Em apps/api: Drizzle + Postgres. Tabelas clinics, professionals, working_hours, blocks,
services, appointments, audit_log. Instantes em timestamptz.
Crie a migration com a extensão btree_gist e a constraint de exclusão descrita no CLAUDE.md
(appointments não canceladas não podem se sobrepor para o mesmo profissional).
Seed fictício: 1 clínica em America/Sao_Paulo (antecedência 120 min, horizonte 60 dias,
bloqueio de Carnaval 2027-02-15..17), 2 profissionais com horários diferentes (um com almoço,
um que não atende sexta à tarde), férias de um deles, 3 serviços (consulta 30, retorno 15,
procedimento 60) e algumas consultas, incluindo uma cancelada.
Scripts db:migrate, db:seed, db:reset. Crie src/clock.ts com um Clock injetável.
```

### B3. API HTTP 🟢 + OpenAPI 🟡

```
Em apps/api, com @hono/zod-openapi:
- GET /professionals/:id/availability?from=YYYY-MM-DD&to=YYYY-MM-DD&serviceId=
  → { timezone, days: [{ date, slots: [{ start, end }] }] }
- POST /appointments { professionalId, serviceId, patientName, startsAt }
  → 201 com a consulta, ou 422 { error: "SLOT_UNAVAILABLE", reason } com o motivo do domínio
- DELETE /appointments/:id → cancela (soft: status = cancelled). 404 se não existe, idempotente se já cancelada.
- GET /appointments?professionalId&from&to (vai servir ao front depois)
As rotas só validam (Zod), chamam o domínio e traduzem a resposta. Nenhuma regra nas rotas.
Clock injetado no app (createApp({ db, clock })).
Docs em /docs (Scalar) a partir do OpenAPI gerado.
Testes de integração com bun test contra o Postgres do docker (banco de teste separado,
truncate entre testes) cobrindo: marca → slot some da disponibilidade; cancela → volta;
recusa com motivo; payload inválido → 400.
```

### B4. Concorrência 🟡

```
Garanta que dois POST /appointments simultâneos para o mesmo horário resultem em exatamente
1 sucesso (201) e 1 recusa (409 "horário já ocupado").
A garantia é a constraint de exclusão; capture o erro 23P01 do Postgres e traduza.
Escreva um teste que dispara N=20 requisições em paralelo (Promise.all) para o mesmo slot
e verifica: 1 criada, 19 recusadas, 1 linha no banco. Outro teste com slots que se SOBREPÕEM
parcialmente (10:00–10:30 e 10:15–11:15 com serviço de 60 min).
No docs/decisoes.md e no README, explique por que escolhi constraint de exclusão em vez de
lock/SELECT FOR UPDATE/serializable, e o que aconteceria só com a checagem em código (race).
```

### B5. Serviços com durações diferentes 🟡

```
Garanta que disponibilidade e marcação usam a duração do serviço escolhido
(retorno 15, consulta 30, procedimento 60). Testes: procedimento de 60 min não aparece às 11:30
num expediente que termina 12:00, mas retorno de 15 min aparece às 11:45.
Documente a escolha do passo dos slots por serviço.
```

### B6. Fuso horário de verdade 🔴

```
Adicione testes do motor e da API rodando com o processo em TZ=UTC:
- clínica em America/Manaus (UTC-4): expediente 08:00 local = 12:00Z; o "dia" da disponibilidade
  é o dia de Manaus, inclusive para consultas perto da meia-noite UTC
- clínica fictícia num fuso com horário de verão (America/New_York): dia da troca de horário
  (2027-03-14 e 2027-11-07) — slots não duplicam nem somem errado na hora que não existe/repete
Rode a suíte com TZ=UTC e TZ=Asia/Tokyo no CI (matriz) para provar que o servidor não depende do fuso local.
```

### B7. Encaixe 🔴

```
Implemente o encaixe conforme o CLAUDE.md: POST /appointments aceita
override: { reason: string (min 5 chars), createdBy: string }. Com override, as regras 1–3 são
ignoradas, mas sobreposição continua proibida. Grava isOverride, overrideReason, createdBy e um
registro em audit_log (quem, quando, o quê, motivo). A disponibilidade pública NÃO mostra horários
de encaixe. Testes: encaixe fora do expediente funciona e é auditado; encaixe sobreposto → 409;
sem motivo → 400.
```

---

## FRONT — Agenda com dropdown

### F1. Regras do menu (testes primeiro) 🟢

```
Em packages/shared/src/menu-actions, implemente getMenuActions(appointment, now) conforme a
tabela do CLAUDE.md. Sempre retorna as 5 ações, com disabled e um reasonIfDisabled em português
("Consulta já realizada", "Horário ainda não chegou").
Teste em tabela (test.each) TODAS as combinações de 5 status × (passado | futuro | exatamente agora).
Documente que "já passou" = startsAt <= now.
```

### F2. Dados mockados + API fake 🟢🟡

```
Em apps/web/src/lib/fake-api:
- gerador determinístico (seed fixa) de ≥ 2 profissionais e ≥ 30 consultas fictícias espalhadas
  pela semana atual e pela anterior/próxima, com todos os status e horários passados e futuros
- funções listAppointments({ weekStart, professionalId }), updateStatus(id, status),
  reschedule(id, startsAt) com latência aleatória (200–800 ms) e taxa de falha configurável
  (padrão 15%, desligável em teste via env/param)
Dados em memória no cliente (ou route handlers do Next — escolha e justifique).
```

### F3. Tela da agenda 🟢

```
Monte a tela /agenda (Next App Router + Tailwind + TanStack Query):
- cabeçalho com "Semana anterior", "Hoje", "Próxima semana" e o intervalo da semana
- faixa com os 7 dias e a contagem de consultas de cada dia (já filtrada por profissional/status);
  clicar num dia seleciona e lista as consultas dele; dia selecionado com aria-pressed/aria-current
- <select> nativo de profissional (Todos + cada um) e de status
  (Todos, Aguardando confirmação, Confirmadas, Realizadas, Canceladas, Não compareceu)
- busca por nome do paciente dentro do dia selecionado (ignorando acento e caixa)
- lista de consultas com hora, paciente, profissional, serviço, badge de status e o botão ⋯
  (por enquanto um placeholder)
- estados de carregamento, vazio ("Nenhuma consulta neste dia") e erro com "Tentar de novo"
Lógica de filtro/agrupamento em funções puras com testes. Componentes pequenos.
Textos de interface claros, em português.
```

### F4. MenuButton do zero 🟢 (o centro do desafio)

```
Crie apps/web/src/components/menu-button SEM nenhuma lib de dropdown/posicionamento,
seguindo o padrão WAI-ARIA APG Menu Button e TODAS as regras do CLAUDE.md:
- abrir/fechar com clique, Enter, Espaço; ↓/↑ abrem focando primeiro/último habilitado
- setas navegam pulando desabilitados (com wrap), Home/End, Esc fecha e devolve foco, Tab fecha
- itens desabilitados visíveis com aria-disabled e o motivo (title ou texto secundário)
- clique fora fecha e devolve foco ao botão ⋯
- portal no body + posicionamento próprio: abre para baixo, vira para cima se não couber,
  corrige horizontal na borda da tela, reposiciona em scroll/resize
- só um menu aberto por vez
Separe a lógica de teclado/foco num hook (useMenuButton) e o cálculo de posição numa função pura
computeMenuPosition(triggerRect, menuSize, viewport) com testes unitários (embaixo, flip para cima,
borda direita, borda esquerda).
Testes com Vitest + Testing Library + user-event: cada tecla, pulo de desabilitados, foco devolvido,
aria-expanded, clique fora.
Plugue na lista usando getMenuActions; escolher uma ação muda o status na tela (via mutation).
No docs/decisoes.md: roving tabindex vs aria-activedescendant, e por que portal.
```

### F5. Filtros na URL, modal de remarcar, confirmação de cancelar 🟡

```
- Semana, dia selecionado, profissional, status e busca na URL com nuqs
  (recarregar mantém a tela; links compartilháveis; voltar do navegador funciona)
- "Remarcar" abre um modal (Radix Dialog é permitido) para escolher data e horário,
  validando no fuso da clínica; foco vai para o modal e volta ao ⋯ ao fechar
- "Cancelar" abre confirmação ("Cancelar a consulta de X às 14:30? Essa ação não pode ser desfeita")
Testes de componente para os dois modais.
```

### F6. Atualização otimista com falha 🟡

```
Com TanStack Query: mutations de status e remarcação otimistas (onMutate atualiza o cache,
onError desfaz com o snapshot, onSettled invalida). Na falha, mostrar toast acessível
(role="status"/aria-live) "Não foi possível confirmar a consulta de X. A mudança foi desfeita."
com botão "Tentar de novo". Contagem da faixa de dias também atualiza otimista.
Testes com a fake API forçada a falhar: estado volta ao original e o toast aparece.
```

### F7. Layout no celular 🟡

```
Ajuste para 360 px: faixa de dias rolável horizontalmente com snap e dia selecionado visível,
filtros empilhados, cards em vez de linha, alvo de toque ≥ 44 px, menu ⋯ sem sair da tela.
Verifique no Playwright com viewport de celular (screenshot no relatório).
```

### F8. Fuso horário + e2e só com teclado 🔴

```
- Garanta que semana, "Hoje", agrupamento por dia, horários exibidos e "já passou" usam
  America/Sao_Paulo mesmo com o navegador em outro fuso. Testes unitários com TZ=Asia/Tokyo
  e um caso de consulta às 22:30 de São Paulo (que é outro dia em UTC).
- Playwright: projeto com timezoneId "Asia/Tokyo" e page.clock fixo. Um teste SÓ COM TECLADO:
  Tab até a navegação, troca de semana, seleciona dia, filtra status, abre o ⋯ da última
  consulta da lista com Enter, navega com setas (pulando desabilitado), confirma com Enter,
  verifica a mudança de status e que o foco voltou ao botão ⋯; depois Esc em outro menu.
- Rode @axe-core/playwright na tela e zere as violações sérias.
Adicione os e2e ao CI.
```

---

## FINAL

### I1. Integração front ↔ back (opcional, se sobrar tempo) 🟡

```
Adicione um modo NEXT_PUBLIC_API_MODE=real em que a agenda lê GET /appointments da apps/api
e o modal de remarcar usa GET /availability para oferecer só horários livres.
O modo fake continua o padrão para quem só quer avaliar o front.
```

### R1. README e revisão 🟢

```
Escreva o README.md final em português:
1. O que é (2 desafios, links para os enunciados)
2. Como rodar (pré-requisitos, comandos exatos, URLs: web, api, docs da API)
3. Como rodar os testes (unit, integração, e2e) e o que cada suíte prova
4. Checklist de entregáveis/bônus/hard core de cada desafio marcando o que foi feito
5. Decisões principais (resumo do docs/decisoes.md): constraint de exclusão, intervalo semiaberto,
   ordem dos motivos, fuso, MenuButton do zero (foco, posicionamento), otimista
6. O que ficou de fora e por quê
7. Uso de IA: como usei o Claude Code e como revisei
Depois faça uma revisão crítica do repositório inteiro como se fosse o avaliador da Analu:
liste problemas de legibilidade, testes faltando, casos de borda não cobertos e corrija.
```

---

## Antes de entregar

- [ ] `bun install && docker compose up -d && bun run dev` funciona num clone limpo
- [ ] CI verde
- [ ] Repositório **público** e compartilhado com o usuário JulioPeixoto no GitHub
- [ ] Conseguir explicar: constraint de exclusão / 23P01, intervalo `[início, fim)`, por que `now` é injetado,
      roving tabindex, flip do menu, rollback do otimista, conversão de fuso com Luxon