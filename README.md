# Desafio técnico Analu

Solução de dois desafios do processo seletivo da Analu
([enunciados](https://github.com/JulioPeixoto/analu-jobs)):

- **Back:** [motor de disponibilidade de agenda](https://github.com/JulioPeixoto/analu-jobs/blob/HEAD/desafios/disponibilidade-agenda.md)
  (`apps/api` + `packages/shared`)
- **Front:** [agenda com dropdown](https://github.com/JulioPeixoto/analu-jobs/blob/HEAD/desafios/agenda-dropdown.md),
  com o menu de ações (⋯) feito do zero (`apps/web` + `packages/shared`)

Todos os nomes, telefones e consultas são fictícios.

## Estrutura

```
apps/
  api/        # Bun + Hono + PostgreSQL (Drizzle): rotas, banco e seed
  web/        # Next.js (App Router) + Tailwind: a tela /agenda
packages/
  shared/     # tipos e regras puras usadas pelos dois apps
              # (motor de disponibilidade e regras do menu ⋯)
docs/
  decisoes.md # o quê, por quê e alternativa descartada de cada escolha
CLAUDE.md     # regras do projeto para o Claude Code (ver "Uso de IA")
PROMPTS.md    # roteiro em etapas
```

## Como rodar

Pré-requisitos: [Bun](https://bun.sh) 1.3+ e Docker (para o Postgres).

```bash
bun install
docker compose up -d db
cd apps/api && bun run db:migrate && bun run db:seed && cd ../..
bun run dev
```

| O quê                        | Endereço                                        |
| ---------------------------- | ----------------------------------------------- |
| Agenda (front)               | http://localhost:3000 (vai direto para /agenda) |
| API                          | http://localhost:3333                           |
| Documentação da API (Scalar) | http://localhost:3333/docs                      |

Esses passos foram conferidos num clone limpo do repositório (detalhes em `docs/decisoes.md`,
"Teste do zero").

Banco (dentro de `apps/api`):

```bash
bun run db:migrate   # aplica as migrations pendentes
bun run db:seed      # APAGA os dados e recria os dados fictícios
bun run db:reset     # apaga as tabelas, migra e faz o seed (banco do zero)
bun run db:generate  # gera migration nova depois de mudar src/db/schema.ts
```

## API

Documentação interativa (Scalar) em **http://localhost:3333/docs**: dá para testar as rotas
pelo navegador. Especificação OpenAPI em `/openapi.json`.

| Rota                                  | O que faz                                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /professionals/:id/availability` | horários livres por dia (`?from=2027-02-03&to=2027-02-05&serviceId=consulta`)                        |
| `POST /appointments`                  | marca: 201, ou 409 (horário ocupado) / 422 (indisponível) com o motivo. Com `override`, é um encaixe |
| `DELETE /appointments/:id`            | cancela (não apaga; cancelar de novo devolve 200)                                                    |
| `GET /appointments`                   | lista por período (`?from=...T00:00:00-03:00&to=...&professionalId=`)                                |

Exemplos com os dados do seed (`prof-helena`, `prof-rafael`; serviços `consulta`, `retorno`,
`procedimento`):

```bash
curl "http://localhost:3333/professionals/prof-helena/availability?from=2027-01-04&to=2027-01-08"

curl -X POST http://localhost:3333/appointments -H "content-type: application/json" \
  -d '{"professionalId":"prof-helena","serviceId":"consulta","patientName":"Paciente Teste","startsAt":"2027-01-05T09:00:00-03:00"}'

# Encaixe num domingo, fora do expediente: 201, com quem fez e por quê, e uma linha no audit_log.
# Sem o "override", o mesmo pedido recebe 422 "fora do horário de atendimento".
curl -X POST http://localhost:3333/appointments -H "content-type: application/json" \
  -d '{"professionalId":"prof-helena","serviceId":"consulta","patientName":"Paciente Teste","startsAt":"2027-01-10T10:00:00-03:00","override":{"reason":"Paciente com dor aguda","createdBy":"recepcao-ana"}}'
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

Desde o encaixe, a marcação grava numa transação (consulta e auditoria juntas) que começa travando
a linha do profissional (`SELECT ... FOR UPDATE`). Essa trava não é a garantia contra marcação
dupla, que continua sendo a constraint. Ela só põe em fila os pedidos do mesmo profissional: sem
ela, pedidos simultâneos esperavam uns pelos outros dentro da checagem da constraint, e o Postgres
abortava alguns com deadlock, que virava 500. Medição na etapa B7 do `docs/decisoes.md`.

O teste `apps/api/test/api/concurrency.test.ts` dispara 20 pedidos em paralelo e confere: 1
criado, 19 recusados com 409, 1 linha no banco. Detalhes em `docs/decisoes.md` (etapa B4).

### Encaixe

Com `override: { reason, createdBy }` no corpo do `POST /appointments`, a marcação é um encaixe:

- ignora a antecedência mínima, o horizonte, o expediente e os bloqueios;
- **não** ignora a sobreposição: em cima de outra consulta continua dando 409;
- o motivo precisa de pelo menos 5 caracteres, sem contar os espaços das pontas; sem ele, 400;
- grava `isOverride`, `overrideReason` e `createdBy` na consulta e uma linha no `audit_log` (quem,
  quando, o quê, por quê), na mesma transação: não existe encaixe sem registro;
- a disponibilidade pública não muda: o encaixe não abre horário para os outros.

A API não tem login, então `createdBy` vem no próprio pedido. Com autenticação, viria do usuário
logado.

## Front (agenda)

Abra **http://localhost:3000** (vai direto para `/agenda`): semana com navegação, faixa de dias
com a contagem de consultas, filtros de profissional e status, busca de paciente no dia e a lista
de consultas. Datas e horas sempre no fuso da clínica (São Paulo), seja qual for o do navegador.
Dia, filtros e busca ficam na URL (`/agenda?dia=2027-02-01&status=confirmed`): recarregar mantém a
tela, e o link pode ser compartilhado.

Cada consulta tem um menu de ações **⋯** feito do zero (sem lib de dropdown), no padrão Menu
Button do W3C: dá para usar só com o teclado (↓/↑ pulam as ações indisponíveis, Esc fecha e
devolve o foco), as ações indisponíveis mostram o motivo, e o menu vira para cima quando não cabe
embaixo. Escolher uma ação muda o status da consulta na tela. **Remarcar** abre um modal para
escolher a nova data e o horário, sempre no fuso da clínica. **Cancelar** pede confirmação antes,
porque não se desfaz.

As mudanças de status aparecem na hora (atualização otimista). Se a API falhar, a consulta volta ao
que era e um aviso oferece "Tentar de novo".

O front usa uma **API fake** em memória (`apps/web/src/lib/fake-api`), não a `apps/api`. Os dados
são fictícios, gerados com seed. Cada chamada tem latência de 200–800 ms e **15% de chance de
falha**, para mostrar os estados de carregamento e erro e o desfazer da atualização otimista.
Para mudar a taxa de falha, copie `apps/web/.env.example` para `apps/web/.env.local` e ajuste
`NEXT_PUBLIC_FAKE_API_FAILURE_RATE` (0 desliga, 1 falha sempre).

## Testes

```bash
bun run test         # todos os testes, um pacote por vez (bun test no shared/api, Vitest no web)
                     # os testes da API precisam do Postgres rodando (docker compose up -d db)
bun run lint         # ESLint (falha também com warning)
bun run typecheck    # tsc --noEmit em todos os pacotes
bun run format:check # Prettier

# e2e (Playwright): faz o build de produção do web, sobe na porta 3100 e abre um Chromium.
# Na primeira vez, baixe o navegador: cd apps/web && bunx playwright install chromium
bun run e2e
```

O CI (GitHub Actions) roda os quatro primeiros comandos, com um Postgres 16 como serviço. Os testes
rodam duas vezes, com a máquina em `TZ=UTC` e em `TZ=Asia/Tokyo`: o resultado só pode depender do
fuso da clínica. Os e2e rodam num job à parte.

O que cada suíte prova:

- **`packages/shared`** (80 testes, `bun test`): as regras puras, com um "agora" fixo.
  - Motor: as 4 regras do horário livre e a ordem dos motivos, os casos do enunciado (consulta que
    passa do fim do expediente, bloqueio de meio período, cancelada liberando o horário,
    antecedência e horizonte), a duração por serviço e o fuso: clínica em Manaus e os dias de troca
    do horário de verão em Nova York. No encaixe, só a sobreposição vale.
  - Menu ⋯: os 5 status, com o horário no futuro, no instante do início e no passado.
- **`apps/api`** (67 testes, `bun test` + Postgres no banco `analu_test`, recriado sozinho): a API
  com banco de verdade. Respostas 201, 409 e 422 com o motivo, 404 e 400; cancelar devolve o
  horário à disponibilidade; a constraint de exclusão; 20 marcações simultâneas resultando em uma
  só; a clínica em Manaus; o seed; a OpenAPI. O encaixe: aceito fora das regras e auditado, 409 em
  cima de outra consulta, 400 sem motivo, 10 encaixes simultâneos resultando em um só.
- **`apps/web`** (212 testes, Vitest + jsdom + Testing Library + user-event):
  - o menu ⋯ como o usuário usa: cada tecla, pulo dos desabilitados, foco devolvido ao ⋯, clique
    fora, atributos ARIA;
  - a conta da posição do menu (embaixo, vira para cima, bordas);
  - o Select dos filtros;
  - a tela da agenda: semana, dias, filtros, busca, carregamento, vazio, erro, ações mudando o
    status, remarcar e a confirmação de cancelar; com um filtro de status, a consulta que muda de
    status sai da lista, um aviso explica e o foco vai para o título do dia;
  - o fuso: a consulta às 22:30 de São Paulo (já o dia seguinte em UTC) fica no dia dela;
  - a atualização otimista: a mudança antes da resposta, o desfazer na falha e o "Tentar de novo";
  - o estado na URL: abrir pela URL, gravar nela e ignorar valores inválidos;
  - os modais, a conta de rolagem da faixa de dias e a API fake.
- **e2e (`apps/web/e2e`, Playwright, 2 testes):** a agenda de verdade num Chromium com o fuso de
  Tóquio e o relógio parado (quarta às 15:00 em São Paulo, já quinta em Tóquio).
  - **Só com teclado:** Tab até a navegação, semana anterior, escolhe o dia, filtra "Confirmadas",
    abre o ⋯ da última consulta com Enter, as setas pulam o item desabilitado, Enter marca como
    realizada, o foco vai para o título do dia (a consulta saiu da lista filtrada); de volta a
    "Todos", outra ação devolve o foco ao ⋯ e Esc fecha outro menu.
  - **axe:** nenhuma violação séria ou crítica na tela, com o menu aberto e com os dois modais.

## Checklist dos desafios

### Back: motor de disponibilidade

Entregáveis

- [x] Servidor HTTP (Bun + Hono)
- [x] `GET /professionals/:id/availability`: horários livres agrupados por dia, no fuso da clínica
- [x] `POST /appointments`: marca uma consulta, ou recusa com o motivo
- [x] `DELETE /appointments/:id`: cancela, e o horário volta a ficar livre
- [x] Postgres, com seed de uma clínica e dois profissionais fictícios
- [x] Testes das regras, com os quatro casos pedidos e sem o relógio de verdade

Bônus

- [x] Concorrência: constraint de exclusão, provada com 20 pedidos simultâneos (seção acima)
- [x] Serviços com durações diferentes (consulta 30, retorno 15, procedimento 60): o serviço
      define a duração da consulta e o passo dos horários livres
- [x] Documentação da API: OpenAPI + Scalar em `/docs`

Hard core

- [x] Fuso horário de verdade: testes com a clínica em `America/Manaus` (inclusive perto da
      meia-noite UTC) e em `America/New_York` nos dois dias de troca do horário de verão. O CI roda
      todos os testes com a máquina em `TZ=UTC` e em `TZ=Asia/Tokyo`.
- [x] Encaixe: `override: { reason, createdBy }` no `POST /appointments` ignora antecedência,
      horizonte, expediente e bloqueios, mas não a sobreposição (409). Grava quem fez e por quê na
      consulta e no `audit_log`, na mesma transação. Motivo com menos de 5 caracteres dá 400.

### Front: agenda com dropdown

Entregáveis

- [x] Agenda semanal com "Semana anterior", "Hoje" e "Próxima semana"
- [x] Faixa com os 7 dias e a quantidade de consultas de cada um; clicar num dia lista as consultas
- [x] Filtro de profissional ("Todos" ou um profissional)
- [x] Filtro de status: Todos, Aguardando confirmação, Confirmadas, Realizadas, Canceladas, Não
      compareceu
- [x] Busca de paciente pelo nome no dia selecionado (ignora acento e maiúsculas)
- [x] Menu de ações (⋯) em cada consulta, com as regras da tabela
- [x] API fake com 2 profissionais e pelo menos 30 consultas, todos fictícios
- [x] Testes das regras do menu

Regra principal: o menu feito do zero

- [x] Abre e fecha com clique, Enter, Espaço e Esc
- [x] Setas navegam pelos itens, pulando os desabilitados
- [x] Clique fora fecha e devolve o foco ao ⋯
- [x] Segue o padrão Menu Button do WAI-ARIA
- [x] Não é cortado no fim da lista nem na borda da tela

Bônus

- [x] Dia, filtros e busca na URL (`nuqs`): recarregar mantém a tela, o link pode ser
      compartilhado e o "voltar" do navegador desfaz a troca
- [x] Remarcar abre um modal para escolher nova data e horário
- [x] Cancelar pede confirmação, com o foco começando em "Voltar"
- [x] Layout para celular: em 360 px a faixa de dias rola de lado e mostra o dia selecionado,
      botões e campos têm 44 px, os nomes quebram linha e o menu ⋯ fica dentro da tela
- [x] Atualização otimista: o status muda na hora; se a API fake falhar, a consulta volta ao que
      era e um aviso oferece "Tentar de novo"

Hard core

- [x] Fuso horário: dia, semana, "Hoje" e "já passou" são calculados em `America/Sao_Paulo`.
      Há testes com a clínica em Manaus e em Nova York, e o CI roda a suíte do web com a máquina em
      `TZ=UTC` e em `TZ=Asia/Tokyo`.
- [x] Teste end-to-end (Playwright) usando só o teclado, com o navegador em `Asia/Tokyo` e o relógio
      parado, mais o axe sem violações sérias. Roda no CI.

## Decisões principais

O registro completo, com as alternativas descartadas, está em [`docs/decisoes.md`](docs/decisoes.md).

- **Regra de negócio é função pura, no `packages/shared`.** O motor (`checkSlot`,
  `getAvailability`) e o menu (`getMenuActions`) não leem relógio, banco nem o fuso da máquina: o
  "agora" chega como parâmetro. Os testes usam um "agora" fixo, e a mesma regra roda na API e no
  front.
- **Intervalos semiabertos `[início, fim)`.** A consulta que termina 10:00 não conflita com a que
  começa 10:00, e a que termina 12:00 cabe no expediente que acaba 12:00. É a mesma semântica do
  `tstzrange(..., '[)')` da constraint, então domínio e banco concordam.
- **Ordem dos motivos:** antecedência e horizonte, depois expediente, depois bloqueio, depois
  horário ocupado. A primeira regra que falha vira o motivo. Vai do mais geral ao mais específico:
  num domingo, "fora do horário de atendimento" ajuda mais que "horário já ocupado".
- **Sem marcação dupla: constraint de exclusão no Postgres.** A checagem em código dá a mensagem
  amigável; a constraint garante sob concorrência (`23P01` vira 409). Horário ocupado é 409; as
  outras recusas são 422.
- **Encaixe:** fura as regras da agenda, mas não a sobreposição: duas consultas no mesmo horário
  não cabem, e a constraint barraria de qualquer jeito. Consulta e `audit_log` gravam na mesma
  transação, que trava a linha do profissional para pedidos simultâneos não darem deadlock. O
  `audit_log` não guarda o nome do paciente: a tabela nunca muda, e um dado pessoal ali não
  poderia ser apagado.
- **Fuso:** o banco guarda instantes em `timestamptz` (UTC). Toda conta de "dia" usa a zona IANA
  da clínica, com Luxon, nunca com `Date`. O horizonte conta dias de calendário da clínica. No
  front, "já passou" é `startsAt <= now`: no instante do início a consulta já começou.
- **Menu ⋯ do zero:**
  - o foco vai de verdade para o item (roving tabindex), em vez de `aria-activedescendant`;
  - itens desabilitados continuam visíveis, com `aria-disabled` e o motivo, e as setas os pulam;
  - o menu é renderizado num portal no `body`, para nenhum `overflow` cortá-lo;
  - a posição vem de uma função pura (`computeMenuPosition`) que vira para cima quando não cabe e
    respeita as bordas, recalculada em scroll e resize.
- **Filtros com Select próprio**, no padrão combobox "select-only" do W3C: a lista aberta do
  `<select>` nativo não aceita estilo.
- **O nome acessível contém o texto visível** (WCAG 2.5.3), como o axe cobra: o dia da faixa se
  chama "qua 3, 3 consultas" (a data por extenso vai na descrição), e o item desabilitado do menu
  se chama "Confirmar Horário já passou". Quem usa comando de voz fala o que vê.
- **API fake no navegador:** dados determinísticos (seed + "agora" injetado), latência e falhas
  simuladas para exercitar os estados de carregamento e erro.
- **Atualização otimista:** o status muda na hora; na falha, desfaz **só a consulta que falhou**
  (restaurar a lista inteira apagaria outra mudança feita no meio tempo). Remarcar espera o
  servidor, para a recusa "horário já ocupado" aparecer dentro do modal.
- **Estado na URL (`nuqs`):** dia, filtros e busca, validados ao ler (data que não existe ou
  status desconhecido viram o padrão). Trocar de dia ou filtro entra no histórico; digitar na
  busca, não.

## O que ficou de fora e por quê

Segui o que o enunciado recomenda: entregar o básico dos dois desafios bem feito, testado e
explicado antes dos extras. Depois vieram todos os bônus e o hard core dos dois desafios. Ficaram
de fora:

- **Layout de celular no e2e:** o e2e roda numa tela de desktop; o layout de 360 px foi conferido
  à mão.
- **Uma violação moderada do axe:** com o menu ⋯ aberto, o axe avisa (regra `region`, de boas
  práticas) que o menu está fora dos landmarks. É de propósito: o menu fica num portal no `body`
  para nenhum `overflow` cortá-lo, e só existe enquanto está aberto.
- **Integração front ↔ back:** o front usa a API fake, que o enunciado permite. A tela conversa
  com os dados por uma interface (`AgendaApi`); ligar a API real seria implementá-la chamando a
  `apps/api`.

## Uso de IA

Usei o Claude Code (Anthropic) no desafio inteiro, como par de programação.

- **Regras antes do código.** O [`CLAUDE.md`](CLAUDE.md) define o que não se negocia: dados
  fictícios, menu sem biblioteca, regra pura com o "agora" injetado, teste junto com cada regra,
  commits pequenos. O [`PROMPTS.md`](PROMPTS.md) divide o trabalho em etapas. Os dois estão no
  repositório para mostrar exatamente o que foi pedido.
- **Uma etapa por vez.** Cada etapa só termina com testes, lint e typecheck verdes e commits
  pequenos. As decisões vão para o `docs/decisoes.md` (o quê, por quê, alternativa descartada), e
  é por ele que eu estudo para explicar cada linha.
- **Teste antes da correção.** Nos bugs, o teste é escrito primeiro e precisa falhar pelo motivo
  certo. Foi assim com a marcação simultânea que devolvia 500 em vez de 409, com o deadlock que a
  transação do encaixe criou e com o foco que se perdia ao remarcar para outro dia.
- **Conferência fora dos testes de unidade.** O projeto foi rodado no navegador de verdade (onde
  apareceu a perda de foco ao remarcar) e num clone limpo do GitHub (onde apareceu o timeout dos
  testes da API com os pacotes em paralelo). O e2e e o axe acharam o foco perdido com o filtro de
  status e os nomes acessíveis que não continham o texto visível.
- **Revisão minha.** Eu rodo o projeto, confiro o resultado e peço ajustes. Por exemplo: achei o
  primeiro visual dos filtros feio e pedi para refazer no padrão do W3C. O push é sempre meu.
