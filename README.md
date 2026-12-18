# Desafio técnico Analu

Solução de dois desafios do processo seletivo da Analu
([enunciados](https://github.com/JulioPeixoto/analu-jobs)):

- **Back:** motor de disponibilidade de agenda (`apps/api` + `packages/shared`)
- **Front:** agenda com menu de ações (⋯) feito do zero (`apps/web` + `packages/shared`)

> 🚧 Em construção. Este README será completado ao fim do desafio.

## Estrutura

```
apps/
  api/        # Bun + Hono + PostgreSQL (Drizzle)
  web/        # Next.js (App Router) + Tailwind
packages/
  shared/     # tipos e regras puras usadas pelos dois apps
docs/
  decisoes.md # o quê, por quê e alternativa descartada de cada escolha
```

## Como rodar

Pré-requisitos: [Bun](https://bun.sh) 1.3+ e Docker (para o Postgres).

```bash
bun install
docker compose up -d db
bun run dev          # api em http://localhost:3333, web em http://localhost:3000
```

## Testes e qualidade

```bash
bun run test         # todos os testes (bun test no shared/api, Vitest no web)
bun run lint         # ESLint
bun run typecheck    # tsc --noEmit em todos os pacotes
bun run format:check # Prettier
```

## Checklist dos desafios

_A preencher._

## Decisões principais

_Resumo a preencher. Detalhes em [`docs/decisoes.md`](docs/decisoes.md)._

## O que ficou de fora

_A preencher._

## Uso de IA

_A preencher._
