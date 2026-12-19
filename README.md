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
cd apps/api && bun run db:migrate && bun run db:seed && cd ../..
bun run dev          # api em http://localhost:3333, web em http://localhost:3000
```

Banco (dentro de `apps/api`):

```bash
bun run db:migrate   # aplica as migrations pendentes
bun run db:seed      # APAGA os dados e recria os dados fictícios
bun run db:reset     # apaga as tabelas, migra e faz o seed (banco do zero)
bun run db:generate  # gera migration nova depois de mudar src/db/schema.ts
```

## API

Documentação interativa (Scalar) em **http://localhost:3333/docs** — dá para testar as rotas
pelo navegador. Especificação OpenAPI em `/openapi.json`.

| Rota                                  | O que faz                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /professionals/:id/availability` | horários livres por dia (`?from=2027-02-03&to=2027-02-05&serviceId=consulta`) |
| `POST /appointments`                  | marca: 201, ou 409 (horário ocupado) / 422 (indisponível) com o motivo        |
| `DELETE /appointments/:id`            | cancela (não apaga; cancelar de novo devolve 200)                             |
| `GET /appointments`                   | lista por período (`?from=...T00:00:00-03:00&to=...&professionalId=`)         |

Exemplos com os dados do seed (`prof-helena`, `prof-rafael`; serviços `consulta`, `retorno`,
`procedimento`):

```bash
curl "http://localhost:3333/professionals/prof-helena/availability?from=2027-01-04&to=2027-01-08"

curl -X POST http://localhost:3333/appointments -H "content-type: application/json" \
  -d '{"professionalId":"prof-helena","serviceId":"consulta","patientName":"Paciente Teste","startsAt":"2027-01-05T09:00:00-03:00"}'
```

### Sem marcação dupla, mesmo com pedidos simultâneos

A API checa o horário em código (`checkSlot`) e só depois grava. Dois pedidos ao mesmo tempo
podem ler "livre" antes de qualquer um gravar, e os dois gravariam. Medi: **sem a constraint, 20
pedidos simultâneos para o mesmo horário gravaram 19 ou 20 consultas**.

Quem garante é o próprio Postgres, com uma **constraint de exclusão**:

```sql
EXCLUDE USING gist (professional_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
WHERE (status <> 'cancelled')
```

Não podem existir duas consultas não canceladas do mesmo profissional com intervalos que se
sobrepõem. O banco confere no próprio `INSERT`; o pedido que perde recebe o erro `23P01`, que a
API traduz em **409 "horário já ocupado"**, a mesma resposta da checagem em código.

Por que não lock, `SELECT FOR UPDATE` ou transação serializable:

- `SELECT FOR UPDATE` trava linhas que existem, e um horário livre não tem linha para travar.
- Locks e serializable dependem de todo código que grava lembrar de usá-los. Serializable ainda
  exige repetir a transação quando ela é abortada.
- A constraint fica no schema e vale para qualquer um que grave, inclusive SQL direto.

O teste `apps/api/test/api/concurrency.test.ts` dispara 20 pedidos em paralelo e confere: 1
criado, 19 recusados com 409, 1 linha no banco. Detalhes em `docs/decisoes.md` (etapa B4).

## Front (agenda)

Abra **http://localhost:3000** (vai direto para `/agenda`): semana com navegação, faixa de dias
com a contagem de consultas, filtros de profissional e status, busca de paciente no dia e a lista
de consultas. Datas e horas sempre no fuso da clínica (São Paulo), seja qual for o do navegador.

Cada consulta tem um menu de ações **⋯** feito do zero (sem lib de dropdown), no padrão Menu
Button do W3C: dá para usar só com o teclado (↓/↑ pulam as ações indisponíveis, Esc fecha e
devolve o foco), as ações indisponíveis mostram o motivo, e o menu vira para cima quando não cabe
embaixo. Escolher uma ação muda o status da consulta na tela. **Remarcar** abre um modal para
escolher a nova data e o horário, sempre no fuso da clínica.

Por enquanto o front usa uma **API fake** em memória (`apps/web/src/lib/fake-api`): dados
fictícios gerados com seed, latência de 200–800 ms e **15% de falha** por chamada, para mostrar
os estados de carregamento e erro. Para mudar a taxa de falha, copie `apps/web/.env.example` para
`apps/web/.env.local` e ajuste `NEXT_PUBLIC_FAKE_API_FAILURE_RATE` (0 desliga, 1 falha sempre).

## Testes e qualidade

```bash
bun run test         # todos os testes, um pacote por vez (bun test no shared/api, Vitest no web)
                     # os testes da API precisam do Postgres rodando (docker compose up -d db)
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
