# CLAUDE.md — Desafio técnico Analu (estágio)

Este repositório resolve **dois** desafios do processo seletivo da Analu
(https://github.com/JulioPeixoto/analu-jobs):

- **Back:** Motor de disponibilidade de agenda (`desafios/disponibilidade-agenda.md`)
- **Front:** Agenda com dropdown (`desafios/agenda-dropdown.md`)

Meta: entregar o básico **muito bem feito e testado**, depois todos os bônus, depois o hard core.
Prazo: o mais rápido possível. Prefira o simples e correto ao elaborado.

## Regras inegociáveis

1. **Dados fictícios sempre** (é saúde / LGPD). Nomes inventados, telefones `+55 79 90000-00XX`, nada de CPF.
2. **O menu de ações (⋯) é feito do zero.** Proibido Radix DropdownMenu, shadcn DropdownMenu,
   Headless UI Menu, Floating UI, Popper ou qualquer lib de dropdown/posicionamento.
   (Radix Dialog para modais e `<select>` nativo nos filtros são permitidos.)
3. **Regra de negócio = função pura**, sem I/O, sem `Date.now()` / `new Date()` dentro dela.
   O "agora" (`now`) é sempre **injetado** como parâmetro. Testes nunca usam o relógio real.
4. **Testes antes ou junto da implementação** de qualquer regra. Nada de regra sem teste.
5. **Commits pequenos**, em Conventional Commits em português
   (ex.: `feat(api): calcula slots livres por intervalo de trabalho`). Um commit por passo lógico.
   Rode lint + testes antes de cada commit.
6. O Paulo precisa **explicar cada linha** na entrevista. Então:
   - código legível > código esperto; nomes em inglês, comentários e docs em português
   - nada de abstração "para o futuro"
   - ao fim de cada etapa, registre as decisões em `docs/decisoes.md` (o quê, por quê, alternativa descartada)
7. Não adicione dependência sem dizer por quê no `docs/decisoes.md`.

## Stack (a mesma da Analu, de propósito)

- Monorepo **Bun workspaces + Turborepo**, TypeScript strict em tudo
- `packages/shared` — tipos, schemas Zod e **regras puras** usadas pelos dois apps
- `apps/api` — **Bun + Hono** (`@hono/zod-openapi` + Scalar para docs), **PostgreSQL + Drizzle**, testes com `bun test`
- `apps/web` — **Next.js (App Router) + Tailwind**, TanStack Query, `nuqs` para estado na URL,
  Radix Dialog só nos modais, Vitest + Testing Library para componentes, **Playwright** para e2e
- Datas/fuso: **Luxon** (zonas IANA explícitas). Nunca fazer conta de data com `Date` nativo.
- `docker compose up` sobe o Postgres (e opcionalmente api + web)

## Estrutura

```
apps/
  api/
    src/domain/        # (reexporta do shared) — nada de HTTP aqui
    src/db/            # schema Drizzle, migrations, seed
    src/routes/        # Hono, só traduz HTTP <-> domínio
    src/clock.ts       # Clock injetável (real em prod, fixo em teste)
    test/
  web/
    src/app/           # rotas Next
    src/components/menu-button/   # o dropdown feito do zero
    src/features/agenda/
    src/lib/fake-api/  # API fake com latência e falha configuráveis
    e2e/               # Playwright
packages/
  shared/
    src/types.ts
    src/availability/  # motor de disponibilidade (puro)
    src/menu-actions/  # regras do menu ⋯ (puro)
docs/decisoes.md
README.md
```

## Modelo de domínio (base)

- `Clinic { id, name, timezone, minAdvanceMinutes, horizonDays, blocks: Block[] }`
- `Professional { id, clinicId, name, defaultDurationMinutes, workingHours: Record<Weekday, Interval[]>, blocks: Block[] }`
  - `Interval { start: "HH:mm", end: "HH:mm" }` — horário **local da clínica**
- `Block { from: "YYYY-MM-DD", to: "YYYY-MM-DD", start?: "HH:mm", end?: "HH:mm", reason }`
- `Service { id, name, durationMinutes }` (consulta 30, retorno 15, procedimento 60)
- `Appointment { id, professionalId, serviceId, patientName, startsAt (ISO UTC), endsAt (ISO UTC),
  status: "pending" | "confirmed" | "done" | "cancelled" | "no_show", isOverride, overrideReason?, createdBy? }`
- Banco guarda instantes em `timestamptz` (UTC). Conversão para o fuso da clínica só na borda.

## Regras do back (resumo)

Um slot é livre quando, **nesta ordem de checagem** (o primeiro que falha vira o motivo):
1. respeita antecedência mínima e horizonte → `"antecedência mínima de 2h"` / `"fora do horizonte de 60 dias"`
2. início + duração cabem inteiros num intervalo de trabalho → `"fora do horário de atendimento"`
3. não toca bloqueio da clínica nem do profissional → `"data indisponível: Carnaval"`
4. não sobrepõe consulta não cancelada → `"horário já ocupado"`

Intervalos são **semiabertos** `[início, fim)`: consulta que termina 10:00 não conflita com a que começa 10:00.

**Anti marcação dupla:** constraint de exclusão no Postgres
(`btree_gist` + `EXCLUDE USING gist (professional_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status <> 'cancelled')`).
A checagem no domínio dá a mensagem amigável; a constraint é a garantia real sob concorrência
(violação `23P01` → HTTP 409 "horário já ocupado").

**Encaixe:** `POST /appointments` com `override: { reason }` pula as regras 1–3, grava
`isOverride=true`, `overrideReason`, `createdBy` e um registro em `audit_log`. Sobreposição
continua bloqueada (decisão documentada).

## Regras do front (menu ⋯)

| Ação           | Habilitada quando                                              |
|----------------|----------------------------------------------------------------|
| Confirmar      | status `pending` e o horário ainda não passou                  |
| Remarcar       | status não é `cancelled` nem `done`                            |
| Cancelar       | status não é `cancelled` nem `done`                            |
| Realizada      | horário já passou e status é `pending` ou `confirmed`          |
| Não compareceu | horário já passou e status é `pending` ou `confirmed`          |

"Horário já passou" = `startsAt <= now` (documentar a escolha).
`getMenuActions(appointment, now) → { id, label, disabled, reasonIfDisabled }[]` — sempre os 5 itens.

### MenuButton (WAI-ARIA APG Menu Button)

- Botão: `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`, `aria-label="Ações da consulta de {paciente} às {hora}"`
- Lista: `role="menu"`, itens `role="menuitem"`, desabilitados com `aria-disabled="true"`: continuam visíveis e lidos pelo leitor de tela, mas **são pulados pelas setas** e não executam (o desafio pede isso; o APG permite os dois jeitos — documentar)
- Teclado: Enter/Espaço/↓ abrem e focam o 1º habilitado; ↑ abre e foca o último habilitado;
  ↑/↓ navegam pulando desabilitados (com wrap); Home/End; Esc fecha e devolve foco ao botão;
  Tab fecha; Enter/Espaço no item executa
- Clique fora fecha e devolve o foco ao botão
- Posicionamento: portal no `body`, mede `getBoundingClientRect`, **vira para cima** se não couber
  embaixo, alinha à direita/esquerda para não sair da viewport, reposiciona em scroll/resize
- Roving tabindex ou `aria-activedescendant` — escolher um e justificar

## Fuso horário

- Clínica em `America/Sao_Paulo`. Tudo que é "dia", "semana", "hoje", "já passou" é calculado
  no fuso **da clínica**, nunca do navegador/servidor.
- Teste com `TZ=UTC`, `TZ=Asia/Tokyo` e clínica em `America/Manaus`; um caso com horário de verão
  (ex.: clínica fictícia em `America/New_York` ou `Europe/Lisbon` na troca de horário).
- Playwright roda com `timezoneId: "Asia/Tokyo"` e `page.clock` fixo.

## Comandos (manter atualizado)

- `bun install`
- `docker compose up -d db`
- `bun run db:migrate && bun run db:seed` (em `apps/api`) · `bun run db:reset` (banco do zero) ·
  `bun run db:generate` (migration nova após mudar o schema)
- Testes da API usam o banco `analu_test` (criado e recriado sozinho); precisam do Postgres no ar
- `bun run dev` (turbo, sobe api e web)
- `bun run test` na raiz (turbo, um pacote por vez: `bun test` no shared/api, Vitest no web) · `bun run e2e` (Playwright; na primeira vez, `cd apps/web && bunx playwright install chromium`)
  — não usar `bun test` puro na raiz: ele pegaria os testes do web, que são do Vitest
- `bun run lint` · `bun run typecheck` · `bun run format` / `bun run format:check`

## Como trabalhar comigo (Claude Code)

- Uma etapa do `PROMPTS.md` por vez. Ao terminar: rode os testes, faça os commits, atualize
  `docs/decisoes.md` e me mostre um resumo curto + o que eu preciso saber explicar.
- Se algo do enunciado for ambíguo, **escolha o mais razoável, documente e siga** — não pare para perguntar
  a menos que seja irreversível.
- Nunca marque etapa como pronta com teste falhando.