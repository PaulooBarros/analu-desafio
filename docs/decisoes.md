# Decisões técnicas

Registro das escolhas feitas ao longo do desafio. Cada entrada diz **o quê**, **por quê** e
qual **alternativa foi descartada**. Organizado por etapa (ver `PROMPTS.md`).

---

## Etapa 0 — Setup do monorepo

### Monorepo com Bun workspaces + Turborepo

- **O quê:** um repositório com `apps/api`, `apps/web` e `packages/shared`. O Bun instala e
  liga os pacotes (workspaces); o Turborepo roda `dev`, `build`, `test`, `lint` e `typecheck`
  em todos eles, em paralelo e com cache.
- **Por quê:** é a stack da Analu, e o `shared` deixa o back e o front usarem os mesmos tipos e
  regras puras sem copiar código.
- **Descartado:** dois repositórios separados (tipos duplicados) e pnpm (o Bun já faz o papel
  de gerenciador de pacotes e de test runner).

### TypeScript 6.0, não 7

- **O quê:** `typescript ~6.0.3` fixado na raiz.
- **Por quê:** o TypeScript 7 (o compilador reescrito em Go) já saiu, mas o `typescript-eslint`
  e o `eslint-config-next` declaram suporte só até `<6.1`. Usar o 7 quebraria o lint.
- **Descartado:** TypeScript 7.

### ESLint 9, não 10

- **O quê:** `eslint ^9` com flat config (`eslint.config.mjs`).
- **Por quê:** escolha conservadora. A config do Next depende de plugins (react, import,
  jsx-a11y) que historicamente demoram a acompanhar a versão nova do ESLint. O 9 funciona com
  todos hoje.
- **Descartado:** ESLint 10.

### Lint falha também com _warning_ (`--max-warnings=0`)

- **Por quê:** as regras de acessibilidade do Next (`jsx-a11y`) vêm como _warning_. Como
  acessibilidade é o centro do desafio do menu ⋯, um _warning_ precisa quebrar o CI.

### `packages/shared` exportado como TypeScript cru

- **O quê:** o `package.json` do shared aponta direto para `src/index.ts`. A API (Bun) roda TS
  nativamente; o Next compila o pacote via `transpilePackages`.
- **Por quê:** zero etapa de build no shared, menos coisa para explicar e manter.
- **Descartado:** compilar o shared para `dist/` com tsup/tsc antes de usar.

### Next.js montado à mão, sem `create-next-app`

- **Por quê:** o gerador cria arquivos, configs e dependências que eu não pedi. Montando à mão,
  cada arquivo do `apps/web` tem um motivo e eu consigo explicar todos.

### Testes: `bun test` no shared e na API, Vitest no web

- **Por quê:** o `bun test` é rápido e já vem no Bun, ótimo para regra pura e para a API.
  No front, o ecossistema de testes de componente (jsdom, Testing Library, jest-dom) é
  testado e documentado em cima do Vitest.
- **Consequência:** na raiz, rodar sempre `bun run test` (Turborepo chama o runner certo em
  cada pacote). O `bun test` puro na raiz tentaria rodar os testes do web e falharia.
- Enquanto o shared não tem regras (chegam na etapa B1), o script usa `--pass-with-no-tests`.
  A API já tem um teste de fumaça (`GET /health`) e o web um teste que renderiza a página.

### Typecheck do web: `next typegen && tsc --noEmit`

- **Por quê:** o Next 16 gera tipos das rotas (em `.next/types`). Sem gerar antes, o `tsc`
  num clone limpo (como no CI) não encontraria esses tipos.

### Formatação

- Prettier com `printWidth: 100`, o resto padrão. `CLAUDE.md` e `PROMPTS.md` ficam fora do
  Prettier por serem documentos de trabalho escritos à mão.
- `.gitattributes` força fim de linha LF: desenvolvo no Windows, mas o CI roda em Linux e o
  Prettier compara LF.

### Banco: Postgres 16 via Docker Compose

- Imagem `postgres:16-alpine`, credenciais fictícias, com _healthcheck_ (`pg_isready`) para
  que outros serviços e o CI possam esperar o banco ficar pronto.

### CI (GitHub Actions)

- Em todo push e pull request: `format:check` → `lint` → `typecheck` → `test`, com
  `bun install --frozen-lockfile` (falha se o lockfile estiver desatualizado).
- O Postgres entra no CI na etapa B3, junto com os testes de integração da API.

### Dependências adicionadas

| Pacote                                                                        | Onde        | Por quê                                                                  |
| ----------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| `turbo`                                                                       | raiz        | orquestra os scripts dos pacotes                                         |
| `typescript`                                                                  | raiz        | typecheck (`tsc --noEmit`) em todos os pacotes                           |
| `eslint`, `@eslint/js`, `typescript-eslint`                                   | raiz        | lint com regras recomendadas de JS e TS                                  |
| `prettier`, `eslint-config-prettier`                                          | raiz        | formatação; desliga regras do ESLint que brigam com o Prettier           |
| `@types/bun`                                                                  | shared, api | tipos do Bun e do `bun:test`                                             |
| `hono`                                                                        | api         | framework HTTP (stack da Analu)                                          |
| `next`, `react`, `react-dom`                                                  | web         | o app web                                                                |
| `tailwindcss`, `@tailwindcss/postcss`                                         | web         | estilos (Tailwind v4 roda como plugin do PostCSS)                        |
| `@types/react`, `@types/react-dom`, `@types/node`                             | web         | tipos                                                                    |
| `eslint-config-next`                                                          | web         | regras de React, hooks, acessibilidade e do Next                         |
| `vitest`, `@vitejs/plugin-react`, `jsdom`                                     | web         | test runner do front, com JSX e um DOM simulado                          |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom` | web         | testar componentes como o usuário usa (por papel/texto), matchers de DOM |

---

## Etapa B1 — Tipos e motor de disponibilidade

Código em `packages/shared/src/availability/`. Duas funções puras: `checkSlot` (um horário
está livre?) e `getAvailability` (quais horários estão livres em cada dia?).

### Funções puras com o "agora" injetado

- **O quê:** nenhuma função do motor lê o relógio, o banco ou o fuso da máquina. O `now` chega
  como parâmetro (instante ISO), junto com clínica, profissional e consultas.
- **Por quê:** o resultado depende só da entrada, então os testes usam um "agora" fixo
  (seg 01/02/2027 07:00 em São Paulo) e nunca ficam instáveis com a passagem do tempo. A mesma
  função roda na API e no front.
- **Descartado:** chamar `DateTime.now()` dentro da regra (testes dependeriam do dia em que
  rodam).

### Intervalos semiabertos `[início, fim)`

- **O quê:** todo trecho de tempo inclui o início e exclui o fim. Dois trechos se sobrepõem
  quando `inícioA < fimB && inícioB < fimA` (função `overlaps`).
- **Por quê:** é o jeito natural de agenda: a consulta que termina 10:00 não conflita com a que
  começa 10:00, a consulta que termina 12:00 cabe no expediente que acaba 12:00, e a que
  começa 16:00 não toca o bloqueio 14:00–16:00. É a mesma semântica do `tstzrange(..., '[)')`
  que o Postgres vai usar na constraint (etapa B2), então domínio e banco concordam.
- **Descartado:** intervalos fechados `[início, fim]`, que fariam consultas "encostadas"
  conflitarem e obrigariam a somar/subtrair 1 minuto em todo lugar.

### Ordem dos motivos de recusa

- **O quê:** as 4 regras são checadas nesta ordem e a primeira que falha vira o motivo:
  1. antecedência mínima, depois horizonte
  2. cabe inteiro num intervalo de trabalho
  3. não toca bloqueio da clínica nem do profissional
  4. não sobrepõe consulta não cancelada
- **Por quê:** vai da regra mais geral (quando dá para marcar) para a mais específica (quem já
  está ali). Para a recepção, "fora do horário de atendimento" é mais útil que "horário já
  ocupado" num domingo. No código, cada checagem devolve o motivo ou `null`, e o encadeamento
  com `??` deixa a ordem visível numa linha só.
- Entre os bloqueios, os da clínica vêm antes dos do profissional.

### Antecedência e horizonte: onde fica o limite

- **Antecedência:** o limite é inclusivo. Com "agora" 07:00 e 120 min, 09:00 é aceito e 08:59
  é recusado. A mensagem usa horas quando é hora cheia ("2h") e minutos caso contrário
  ("30 min").
- **Horizonte:** contado em **dias de calendário da clínica**: hoje + 60 dias é o último dia
  aceito, inteiro. Com hoje = 01/02/2027, o último dia é 02/04/2027 (até o fim do expediente)
  e 03/04 já é recusado.
- **Descartado:** horizonte por instante (agora + 60×24h), que cortaria o último dia no meio
  da manhã, dependendo da hora em que a pessoa consulta.

### Quais consultas ocupam o horário

- Toda consulta que não está `cancelled` ocupa: `pending`, `confirmed`, `done` e `no_show`.
  Faltar não devolve o horário: ele já passou.
- Consultas de outros profissionais são ignoradas mesmo que venham na lista.

### Bloqueios

- `from`/`to` são datas locais inclusivas. Sem `start`/`end`, o bloqueio é do dia inteiro;
  com os dois, bloqueia só aquele trecho em cada dia do período.
- Se vier só um dos dois (`start` sem `end`), o motor trata como dia inteiro. A validação de
  entrada (Zod, na API) vai impedir esse caso.
- A mensagem é sempre `data indisponível: {motivo}`, inclusive para bloqueio parcial.

### Grade de slots do `getAvailability`

- **Passo = duração do serviço** (consulta 30, retorno 15, procedimento 60). Sem serviço, vale
  a duração padrão do profissional.
- A grade começa no **início de cada intervalo de trabalho** (08:00, 08:30... e recomeça às
  14:00 depois do almoço). Um slot só entra se terminar até o fim do intervalo.
- Cada candidato passa pelo próprio `checkSlot`. Assim, o que a disponibilidade mostra como
  livre é exatamente o que a marcação aceita, e as regras ficam num lugar só.
- **Todos os dias do período vêm no resultado**, inclusive os sem horário (`slots: []`).
  O front consegue mostrar "sem horários" num domingo sem precisar completar os buracos.
- Os horários saem em ISO **com o offset da clínica** (`2027-02-03T08:00:00-03:00`): quem lê
  vê a hora local da clínica e o instante continua inequívoco.
- **Descartado:** passo fixo de 15 min para qualquer serviço. Ofereceria mais horários, mas
  deixaria buracos de 15 min que nenhum serviço de 30 ou 60 consegue usar.
- **Consequência conhecida:** um retorno de 15 min marcado às 09:15 tira o slot 09:00 da grade
  de consultas de 30 min (09:00–09:30 sobrepõe 09:15–09:30), mesmo que 09:00–09:15 esteja
  livre. O slot 09:30 continua disponível.

### `checkSlot` aceita qualquer minuto

- O `checkSlot` não exige que o início esteja alinhado à grade (09:07 passa, se as regras
  deixarem). A grade é uma sugestão da disponibilidade; quem marca pode precisar de outro
  horário. Encaixe fora das regras é outra coisa (etapa B7).

### Entradas como strings ISO

- Datas, horas e instantes entram e saem como strings (`"YYYY-MM-DD"`, `"HH:mm"`, ISO). É o
  mesmo formato do JSON da API, então não há conversão na borda. Dentro do motor tudo vira
  `DateTime` do Luxon na zona da clínica.
- Instante ISO inválido lança erro (é erro de programação: a API valida antes com Zod).
- Datas `"YYYY-MM-DD"` são comparadas como texto (`from <= date`), porque nesse formato a
  ordem alfabética é a cronológica.

### Testes

- 45 testes em `check-slot.test.ts` e `get-availability.test.ts`, com nomes que contam a regra.
- Os valores esperados são escritos à mão (listas de horários, mensagens), nunca calculados
  pelo próprio código testado.
- Rodei a suíte com o processo em `TZ=UTC`, `TZ=Asia/Tokyo` e `TZ=America/Manaus`: o resultado
  não muda, porque toda conta usa a zona da clínica. (Isso entra no CI na etapa B6.)

| Dependência             | Onde   | Por quê                                                              |
| ----------------------- | ------ | -------------------------------------------------------------------- |
| `luxon`, `@types/luxon` | shared | datas com zona IANA explícita e aritmética de calendário (CLAUDE.md) |

---

## Etapa B2 — Banco, schema e seed

Código em `apps/api/src/db/` e migrations SQL em `apps/api/drizzle/`.

### Anti marcação dupla com constraint de exclusão

- **O quê:** na tabela `appointments`:
  ```sql
  EXCLUDE USING gist (professional_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
  WHERE (status <> 'cancelled')
  ```
  Lê-se: "não podem existir duas linhas com o mesmo profissional **e** intervalos que se
  sobrepõem, ignorando as canceladas".
- **Por quê:** é o banco que garante, de forma atômica, mesmo com duas requisições chegando no
  mesmo milissegundo. A checagem no código (`checkSlot`) dá a mensagem amigável; a constraint é a
  garantia real. Violação = erro `23P01`, que a API traduz em HTTP 409 (veja a etapa B4).
- `'[)'` é o mesmo intervalo semiaberto do motor: consultas encostadas não conflitam.
- **`btree_gist`:** o índice GiST sabe comparar intervalos (`&&`), mas não texto com `=`. A
  extensão ensina o GiST a comparar tipos comuns, o que permite misturar os dois na mesma
  constraint. Já vem no Postgres oficial (é "trusted" desde o 13).
- **Reativar uma cancelada** que agora conflita também é barrado, porque a constraint vale para
  `UPDATE` também (há teste).
- O Drizzle não sabe declarar `EXCLUDE`, então essa parte é uma migration escrita à mão
  (`drizzle/0001_anti_marcacao_dupla.sql`, criada com `drizzle-kit generate --custom`).
- A comparação com lock / `SELECT FOR UPDATE` / serializable está na etapa B4.

### Driver: postgres.js

- **Por quê:** é o driver mais usado com Drizzle no Bun, e o erro do Postgres chega com o `code`
  (`"23P01"`) direto no objeto. O Drizzle embrulha o erro; `postgresErrorCode()` procura o código
  na cadeia de `cause`.
- **Descartado:** o `Bun.SQL` nativo (mais novo, menos documentado com Drizzle) e o `pg`
  (node-postgres), que funcionaria igual mas é mais verboso.

### Tipos das colunas

- **Instantes** (`starts_at`, `ends_at`, `occurred_at`) em `timestamptz`: o Postgres guarda em
  UTC e converte na leitura. O fuso da clínica só aparece na borda.
- **Data e hora locais** da clínica (expediente e bloqueios) em `date` e `time`, sem fuso: o
  fuso é o da clínica, guardado em `clinics.timezone`. Um expediente "08:00" continua 08:00 mesmo
  quando o offset muda (horário de verão).
- **Ids:** cadastros (clínica, profissional, serviço) têm id texto legível (`prof-helena`),
  definido por quem cadastra; consultas e auditoria têm `uuid` gerado pelo banco
  (`gen_random_uuid()`). Ids legíveis deixam seed, testes e exemplos de `curl` fáceis de ler.
- **Expediente** em `working_hours`, uma linha por intervalo (segunda com almoço = 2 linhas).
  Dia da semana como enum `mon..sun`, igual ao tipo `Weekday` do domínio.
- **Bloqueios** numa tabela só, com `clinic_id` **ou** `professional_id`, garantido por
  `CHECK (num_nonnulls(clinic_id, professional_id) = 1)`. Outro `CHECK` exige início e fim de
  horário juntos (ou nenhum). Assim o caso "bloqueio com início e sem fim", que o motor trataria
  como dia inteiro (ver B1), nem chega a existir.
- **Descartado:** duas tabelas de bloqueio (clínica e profissional), com colunas idênticas.
- `audit_log.occurred_at` vem do Clock injetado, não de `now()` do banco, para os testes
  controlarem o "quando".

### Clock injetável (`src/clock.ts`)

- `Clock { now(): string }` devolve o instante em ISO UTC. `systemClock` é o único ponto da API
  que lê a hora real; `fixedClock(iso)` para testes e seed reproduzíveis. A API vai receber o
  clock em `createApp({ db, clock })` (etapa B3).

### Migrations

- `bun run db:generate` (drizzle-kit) gera o SQL a partir do `schema.ts` quando o schema muda.
  As migrations geradas são versionadas e revisadas como código.
- `bun run db:migrate` aplica com o migrator do próprio `drizzle-orm`, sem precisar do
  drizzle-kit em produção.
- `drizzle/meta/` (gerado) fica fora do Prettier.

### Seed

- **Dados fictícios:** "Clínica Fictícia Bem-Estar" em `America/Sao_Paulo` (antecedência 120 min,
  horizonte 60 dias), Dra. Helena (com almoço) e Dr. Rafael (não atende sexta à tarde), 3
  serviços, Carnaval 15–17/02/2027, férias do Rafael, um bloqueio de meio período e 8 consultas
  (uma cancelada, uma realizada, uma falta).
- **Datas relativas ao clock:** as consultas caem na semana passada e na semana que vem, as férias
  daqui a duas semanas. Assim o seed continua útil em qualquer dia em que for rodado. O Carnaval
  é fixo porque é uma data do calendário. Datas montadas com Luxon no fuso da clínica.
- **Idempotente:** o seed apaga tudo e recria dentro de uma transação. Rodar de novo não duplica.
- **Descartado:** datas fixas, que envelheceriam (em poucas semanas tudo estaria no passado e a
  disponibilidade de demonstração ficaria vazia).
- `db:seed` e `db:reset` apagam dados, então se recusam a rodar com `NODE_ENV=production`.

### Testes de integração com banco

- Banco separado `analu_test` no mesmo Postgres. Na primeira vez em cada execução da suíte, o
  helper cria o banco se não existir, apaga todas as tabelas e reaplica as migrations: o banco de
  teste sempre reflete as migrations atuais.
- Cada teste começa com `TRUNCATE` e insere só o que precisa.
- A conexão é compartilhada entre os arquivos (o `bun test` roda todos no mesmo processo) e
  fechada uma vez, num `afterAll` do preload (`test/setup.ts`).
- O CI sobe um Postgres 16 como _service_ com as mesmas credenciais do docker compose.
- Testes: 8 de constraints (sobreposição recusada com `23P01`, encostar é permitido, cancelada
  libera, profissionais diferentes, reativar cancelada conflitante, checks de bloqueio) e 4 do
  seed (contagens, datas relativas no fuso da clínica, Carnaval, idempotência). Rodei também com
  `TZ=Asia/Tokyo`.

| Dependência             | Onde | Por quê                                            |
| ----------------------- | ---- | -------------------------------------------------- |
| `drizzle-orm`           | api  | ORM tipado (stack da Analu)                        |
| `drizzle-kit`           | api  | gera migrations SQL a partir do schema (só em dev) |
| `postgres`              | api  | driver PostgreSQL (postgres.js)                    |
| `luxon`, `@types/luxon` | api  | datas do seed no fuso da clínica e o `systemClock` |

---

## Etapa B3 — API HTTP e OpenAPI

Código em `apps/api/src/`: `routes/` (HTTP), `domain/agenda.ts` (casos de uso) e
`db/queries.ts` (SQL e conversão para os tipos do domínio).

### Rotas

| Método e caminho                      | Resposta                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET /professionals/:id/availability` | `?from&to` (datas da clínica, até 62 dias) e `serviceId` opcional → `{ timezone, days }` |
| `POST /appointments`                  | 201 consulta criada · 409 `SLOT_TAKEN` · 422 `SLOT_UNAVAILABLE` · 404 · 400              |
| `DELETE /appointments/:id`            | 200 consulta cancelada (idempotente) · 404 · 400 (id não é uuid)                         |
| `GET /appointments`                   | `?from&to` (instantes com fuso, `[from, to)`) e `professionalId` opcional                |
| `GET /docs` · `GET /openapi.json`     | página do Scalar · especificação OpenAPI 3.1 gerada dos schemas Zod                      |

### Três camadas, cada uma com um trabalho

- **Rotas** (`routes/`): validam com Zod, chamam o caso de uso e traduzem o resultado em status
  HTTP. Nenhuma regra de negócio.
- **Casos de uso** (`domain/agenda.ts`): buscam os dados, chamam as regras puras do `shared`
  (`checkSlot`, `getAvailability`) e gravam. Devolvem `{ ok: true, ... }` ou `{ ok: false, error }`
  e não sabem nada de HTTP.
- **Queries** (`db/queries.ts`): SQL com Drizzle e conversão da linha do banco para o tipo do
  domínio (`time` "08:00:00" → "08:00", `timestamptz` → ISO UTC, expediente agrupado por dia).
- **Descartado:** regras nas rotas (difícil de testar e de reaproveitar) e uma camada de
  "repositório" com interfaces (abstração sem uso hoje).

### Horário ocupado é 409; as outras recusas, 422

- **O quê:** o `checkSlot` agora devolve `code` além de `reason`. A rota responde
  **409 `{ error: "SLOT_TAKEN", reason: "horário já ocupado" }`** quando o código é `SLOT_TAKEN`
  e **422 `{ error: "SLOT_UNAVAILABLE", reason }`** para antecedência, horizonte, expediente e
  bloqueio.
- **Por quê:** o enunciado da B3 pede 422 para toda recusa do domínio, e o da B4 pede 409 quando
  o banco recusa por conflito. Seguindo os dois ao pé da letra, a mesma situação ("já tem
  consulta nesse horário") daria 422 ou 409 dependendo de quem chegou primeiro por milissegundos.
  Com a escolha acima, o cliente trata conflito sempre do mesmo jeito.
- **Por que `code`:** a rota escolhe o status pelo código, sem comparar o texto da mensagem (que
  pode mudar).
- **Descartado:** 422 para tudo (inconsistente com a B4) e comparar `reason === "horário já ocupado"`.

### Validação de entrada

- `from`/`to` da disponibilidade: datas reais (`2027-02-30` é recusado), `to >= from` e no máximo
  **62 dias** (protege o servidor de pedidos enormes; cobre o horizonte de 60 dias).
- `startsAt` da marcação **precisa ter fuso** (`Z` ou `-03:00`): `2027-02-03T09:00` sem fuso é
  ambíguo e é recusado com 400.
- `patientName` é aparado (`trim`) e não pode ficar vazio.
- Erro de validação: **400 `{ error: "VALIDATION_ERROR", issues: [{ path, message }] }`**, num
  `defaultHook` comum a todos os roteadores.
- Erro inesperado: 500 `{ error: "INTERNAL_ERROR" }`, com o detalhe só no log.

### Datas na listagem x na disponibilidade

- **Disponibilidade** recebe **datas** (`2027-02-03`): "dia" é um conceito da clínica, e a rota
  sabe a clínica pelo profissional.
- **Listagem** recebe **instantes com fuso** (`2027-02-03T00:00:00-03:00`), semiabertos
  `[from, to)`: sem `professionalId` não há uma clínica para interpretar uma data, e o front já
  calcula o início e o fim da semana no fuso da clínica.
- Consultas saem com instantes em **UTC** (`...Z`), como o banco guarda; slots da
  disponibilidade saem com o **offset da clínica**, como o motor gera.

### Marcação

- A consulta nasce **pendente** (`pending`, "aguardando confirmação").
- O fim é calculado pela duração do serviço (`startsAt + durationMinutes`).
- O caso de uso busca só as consultas que tocam o horário pedido e chama o `checkSlot`. A
  garantia contra duas marcações simultâneas é a constraint do banco (veja a etapa B4).

### Cancelamento

- `DELETE` não apaga: muda o status para `cancelled`. Cancelar de novo devolve 200 com a mesma
  consulta (idempotente), porque o resultado desejado ("está cancelada") já vale.
- Consulta já realizada (`done`) não pode ser cancelada: **409 `CANNOT_CANCEL`**. A regra é a do
  menu ⋯ (`getMenuActions`, etapa F1), reaproveitada pela API (ver F1).

### Raiz redireciona para a documentação

- `GET /` responde 302 para `/docs`. Quem abre só `http://localhost:3333` (como o avaliador fará)
  cai na documentação em vez de um "404 Not Found".

### OpenAPI e docs

- `@hono/zod-openapi`: o mesmo schema Zod valida a entrada e gera o OpenAPI. Não há documentação
  escrita à mão que possa ficar desatualizada.
- Scalar em `/docs` lê o `/openapi.json` e permite testar as rotas pelo navegador.

### Testes

- 35 testes novos de integração (`test/api/`) contra o banco de teste, chamando o app com
  `app.request()` e um relógio fixo (seg 01/02/2027 07:00 em São Paulo). Cobrem: marcar → o slot
  some; cancelar → volta; duração do serviço; os 4 motivos de 422; 409; 404; payloads e queries
  inválidos → 400; idempotência do cancelamento; listagem com filtro e ordem; docs.
- Verificado também com o servidor de verdade e os dados do seed.

| Dependência                  | Onde | Por quê                                                 |
| ---------------------------- | ---- | ------------------------------------------------------- |
| `@hono/zod-openapi`, `zod`   | api  | validação das rotas e OpenAPI gerado dos mesmos schemas |
| `@scalar/hono-api-reference` | api  | página de documentação interativa em `/docs`            |
| `@analu/shared`              | api  | tipos e regras puras (motor de disponibilidade)         |

---

## Etapa F1 — Regras do menu de ações (⋯)

Código em `packages/shared/src/menu-actions/`. Uma função pura:
`getMenuActions(appointment, now) → MenuAction[]`.

### Sempre as 5 ações, com motivo quando desabilitada

- **O quê:** a função devolve sempre Confirmar, Remarcar, Cancelar, Marcar como realizada e Marcar
  como não compareceu, nessa ordem. Cada uma tem `disabled` e `reasonIfDisabled`.
- **Por quê:** o menu mostra itens desabilitados (visíveis e lidos pelo leitor de tela) em vez de
  escondê-los: a recepção vê que a ação existe e entende por que não pode usá-la agora.
- **Tipo:** `reasonIfDisabled` é `null` quando a ação está habilitada e um texto quando está
  desabilitada. O tipo garante isso (`{ disabled: false; reasonIfDisabled: null } |
{ disabled: true; reasonIfDisabled: string }`): não existe item desabilitado sem motivo.

### "Já passou" = `startsAt <= now`

- No instante exato do início, a consulta já começou: não dá mais para confirmar, e já dá para
  marcar como realizada ou falta.
- A comparação é entre **instantes** (Luxon, `toMillis()`), não entre textos: `09:00-03:00` e
  `12:00Z` são o mesmo momento (há teste).
- **Descartado:** `startsAt < now`, que deixaria confirmar uma consulta no segundo em que ela
  começa, e "já terminou" (`endsAt <= now`), que impediria registrar falta logo no início.

### Motivos: status antes do horário

| Situação                               | Motivo                     |
| -------------------------------------- | -------------------------- |
| status `cancelled`                     | "Consulta cancelada"       |
| status `done`                          | "Consulta já realizada"    |
| status `no_show`                       | "Paciente não compareceu"  |
| Confirmar com status `confirmed`       | "Consulta já confirmada"   |
| Confirmar pendente com horário passado | "Horário já passou"        |
| Realizada/Falta com horário futuro     | "Horário ainda não chegou" |

- O status é olhado antes do horário: para uma consulta cancelada e passada, "Consulta cancelada"
  explica mais que "Horário já passou".
- **Não compareceu ainda permite Remarcar e Cancelar**, como manda a tabela do enunciado (status
  não é `cancelled` nem `done`): é o caso de oferecer um novo horário a quem faltou.

### Rótulos

- "Realizada" e "Não compareceu" viraram **"Marcar como realizada"** e **"Marcar como não
  compareceu"**: no menu, o verbo deixa claro que é uma ação, não um status.

### A mesma regra na API

- `DELETE /appointments/:id` consulta o `getMenuActions` para saber se "Cancelar" está liberado:
  consulta realizada → 409 `CANNOT_CANCEL` com o motivo. A regra fica num lugar só.
- A exceção é a consulta já cancelada: no menu, "Cancelar" fica desabilitado; na API, cancelar de
  novo responde 200 (idempotente), porque o resultado pedido já vale.

### Testes

- `test.each` com as **15 combinações** (5 status × passado / exatamente agora / futuro), cada uma
  com o motivo esperado de cada uma das 5 ações, escritos à mão.
- Mais: ordem e rótulos, `disabled` ⇔ motivo, comparação de instantes com offsets diferentes,
  instante inválido. 20 testes no total.

---

## Etapa F2 — Dados fictícios e API fake

Código em `apps/web/src/lib/fake-api/`.

### Dados em memória no navegador (e não em route handlers do Next)

- **O quê:** `createFakeApi()` gera os dados e os guarda numa variável dentro da própria função.
  Cada instância tem a sua agenda.
- **Por quê:** é o mais simples que cumpre o papel. Cada aba tem seus dados, os testes criam uma
  instância por teste (isolados, sem limpar nada entre eles), e não há estado no servidor.
- **Descartado:** route handlers do Next guardando os dados no servidor. Mostrariam as
  requisições na aba Network, mas o estado seria compartilhado entre abas e se perderia a cada
  recarga do servidor de desenvolvimento. A latência e as falhas, que é o que importa para testar
  o front, ficam iguais nas duas opções.
- A interface (`listProfessionals`, `listAppointments`, `updateStatus`, `reschedule`) é a mesma que
  a API real vai implementar na etapa I1.

### Dados determinísticos: seed + "agora" injetado

- `generateFakeData({ seed, now })` é uma função pura: mesma seed e mesmo agora → mesmas consultas.
- O sorteio usa um gerador pseudoaleatório com seed (**mulberry32**, ~10 linhas). `Math.random()`
  não aceita seed, então os dados mudariam a cada recarga e os testes não poderiam contar com eles.
- **Datas relativas ao agora:** semana anterior, atual e seguinte (segunda a sexta), no fuso da
  clínica. A agenda tem consultas passadas e futuras em qualquer dia em que for aberta.
- **Sem sobreposição por construção:** no máximo uma consulta por hora da grade (08–11 e 14–17)
  por profissional, e nenhum serviço dura mais de 60 min. Serviços de até 30 min podem começar
  na meia hora.
- **Status coerentes com o horário:** realizada e falta só no passado; no futuro, pendente,
  confirmada ou cancelada. No passado também sobram pendentes e confirmadas (a recepção ainda não
  registrou o que aconteceu): é aí que o menu oferece "Marcar como realizada".
- Com a seed padrão: 2 profissionais e 65 consultas (o enunciado pede ≥ 30).

### Latência e falhas simuladas

- Cada chamada espera um tempo sorteado entre **200 e 800 ms** e falha com chance de **15%**
  (`FakeApiError`).
- **A falha acontece antes de ler ou gravar:** a consulta fica como estava. É o que permite
  desfazer a atualização otimista (etapa F6) voltando ao estado anterior.
- Configurável por parâmetro (`latency`, `failureRate`, `random`) e pela variável
  `NEXT_PUBLIC_FAKE_API_FAILURE_RATE` (0 desliga, para os testes e2e).

### A API fake também valida as regras

- `updateStatus` e `reschedule` recusam o que o menu ⋯ não permite, usando o mesmo
  `getMenuActions` do `shared` (ex.: confirmar uma consulta cancelada → "Consulta cancelada").
  Uma API real faria isso, e o front precisa saber lidar com a recusa.
- `reschedule` mantém a duração, recusa sobreposição com outra consulta ativa do mesmo
  profissional ("horário já ocupado") e **volta o status para pendente**: o novo horário precisa
  ser confirmado com o paciente.
- Os resultados são **cópias**: o componente pode mexer no objeto recebido sem alterar os dados
  da "API" (como aconteceria com dados que vieram pela rede).

### Testes

- 29 testes (Vitest): gerador com seed; determinismo; ≥ 2 profissionais e ≥ 30 consultas; todos
  os status; passado e futuro; as três semanas; realizada/falta só no passado; duração; sem
  sobreposição; filtro por semana e profissional; ordem; cópias; regras do menu; remarcação;
  falha antes de gravar; latência com timers falsos; variável de ambiente.
- Rodados também com `TZ=Asia/Tokyo`.

| Dependência             | Onde | Por quê                                      |
| ----------------------- | ---- | -------------------------------------------- |
| `luxon`, `@types/luxon` | web  | datas no fuso da clínica (semanas, horários) |
| `@analu/shared`         | web  | tipos e regras do menu (`getMenuActions`)    |

---

## Etapa F3 — Tela da agenda

Rota `/agenda` (a raiz redireciona para ela). Código em `apps/web/src/features/agenda/`.

### Organização

- **Funções puras** com teste: `week.ts` (semanas e dias), `filters.ts` (filtros, contagem,
  busca), `format.ts` (textos de data e hora), `labels.ts` (nomes dos status).
- **`useAgendaData`** busca os dados (TanStack Query) e resume tudo em um estado só:
  `loading`, `error` ou `ready`.
- **`AgendaScreen`** guarda o estado da tela e monta componentes pequenos (`components/`):
  navegação da semana, filtros, faixa de dias, busca, lista, badge de status e os estados de
  carregando, vazio e erro.
- `AgendaScreen` recebe a `api` e o `now` por parâmetro. Os testes passam uma API de mentira com
  quatro consultas escritas à mão e um "agora" fixo; o `AgendaApp` liga a tela à API fake e ao
  relógio do navegador.

### Um estado só para dia e semana

- O estado é o **dia selecionado**; a semana é calculada a partir dele (`mondayOf`). Assim, dia e
  semana nunca ficam desencontrados.
- **Descartado:** dois estados (semana e dia), que podem divergir (ex.: semana nova com o dia
  da semana antiga selecionado).
- Trocar de semana mantém o dia da semana (quarta → quarta), como em outras agendas. "Hoje" volta
  para o dia e a semana de hoje.

### A semana inteira de uma vez; filtros no navegador

- Um pedido por semana. Profissional, status e busca filtram a lista já carregada: trocar de
  filtro é instantâneo e não passa pela falha simulada de 15%.
- **Descartado:** mandar o `professionalId` para a API (a fake aceita). Cada troca de filtro
  viraria um pedido, com carregamento e possível erro. Uma semana de clínica tem dezenas de
  consultas, não milhares.
- A contagem da faixa de dias respeita profissional e status, mas **não a busca**: o enunciado
  diz que a busca é "dentro do dia selecionado".

### Datas no fuso da clínica

- "Hoje", os dias da semana e as horas são calculados no fuso da clínica (`lib/clinic.ts`,
  `America/Sao_Paulo`), nunca no do navegador. A tela avisa: "Horários no fuso da clínica".
- Conta com data (somar dias, achar a segunda-feira) é feita em UTC: sem horário de verão,
  "dia + 1" é sempre o dia seguinte.
- Testes com a clínica em `America/Manaus` (o mesmo instante cai em semanas diferentes) e a suíte
  rodada também com `TZ=Asia/Tokyo`.

### Renderizada só no navegador (`use(browser())`)

- **Problema achado no build:** o Next gerou `/agenda` como página estática, com o "hoje" do
  momento do build no HTML. Aberta em outro dia, o navegador calcularia outro "hoje", e o React
  acusaria erro de hidratação. O mesmo aconteceria nos testes e2e, em que o Playwright fixa o
  relógio do navegador.
- **Decisão:** o `AgendaApp` chama `use(browser())` (React 19.3) e a rota o envolve em
  `<Suspense>`. No servidor ele suspende, e o HTML leva o fallback (o esqueleto de
  carregamento); a data é calculada no navegador.
- **Primeira versão:** `dynamic(..., { ssr: false })`. Trocado depois de ler a documentação do
  Next 16.5 (em `node_modules/next/dist/docs`, como pede o `AGENTS.md` que o `next dev` gera).
  Ela indica `use(browser())` quando o código pode carregar junto com a rota e só a renderização
  precisa ser no navegador. O `ssr: false` fica para módulos que leem `window`/`document` ao
  serem importados ou que devem carregar em separado; não é o caso.
- **Descartado:** renderizar no servidor a cada pedido (`force-dynamic`). Ainda discordaria do
  relógio fixo dos testes e não ganha nada: os dados da API fake moram no navegador. Vale rever
  na integração com a API real (I1).

### Estados de carregamento, vazio e erro

- **Carregando:** esqueleto no formato da lista, com `role="status"` ("Carregando consultas…").
- **Vazio:** "Nenhuma consulta neste dia". Com busca: "Nenhum paciente encontrado para “x” neste
  dia".
- **Erro:** "Não foi possível carregar a agenda." com `role="alert"` e "Tentar de novo", que
  refaz só o que falhou.
- Se já há dados e uma atualização em segundo plano falha, a tela continua mostrando os dados.
- A lista de profissionais fica fora do estado `loading`: o filtro não perde as opções enquanto
  outra semana carrega.
- `QueryClient` com **1** nova tentativa automática (o padrão é 3). Com 3, a falha de 15% quase
  nunca apareceria; com 1, a maioria some, mas o estado de erro ainda aparece de vez em quando.

### Acessibilidade

- Dia selecionado com `aria-pressed` (botões de alternância, como pede o enunciado) e o dia de
  hoje com `aria-current="date"`.
- **Descartado** para a faixa de dias: `tablist` ou `radiogroup`, que exigiriam navegação própria
  por setas. Botões comuns já funcionam com Tab, Enter e Espaço.
- O botão do dia mostra "QUA 3" e é lido como "quarta-feira, 3 de fevereiro, 3 consultas"
  (`aria-label`).
  - **Atualização na F8:** o axe acusou que esse nome não contém o texto visível (WCAG 2.5.3).
    Agora o nome é "qua 3, 3 consultas", e a data por extenso vira a descrição. Veja a etapa F8.
- O intervalo da semana tem `aria-live="polite"`: quem usa leitor de tela ouve a semana nova ao
  navegar.
- Filtros com rótulo visível (na primeira versão, `<select>` nativo; depois, o `Select` feito do
  zero, abaixo). Busca também com rótulo visível.
- Foco visível global (`:focus-visible`). Bordas de campo em `slate-500` (contraste de 4,7:1; o
  mínimo para bordas é 3:1).
- O badge de status tem cor **e** texto: a cor ajuda, mas não é a única pista.

### Visual

- Direção sóbria (referências: Linear e Cal.com): cor principal teal, fonte Inter (`next/font`,
  servida pelo próprio app) e horas com algarismos de mesma largura (`tabular-nums`).
- Conferido com screenshots em 1280 px e em 360 px (Edge headless com emulação de celular).
  O screenshot achou um bug que os testes não pegam (o jsdom não aplica CSS): no dia selecionado
  que também era hoje, a cor de "hoje" sobrescrevia a de "selecionado" e o texto ficava ilegível.
  Correção: as classes vêm de uma função (`dayStyle`) com prioridade explícita.

### API fake

- Ganhou `listServices()`: a lista mostra o nome do serviço, e a consulta só traz o `serviceId`.

### Testes

- 11 testes da tela (Testing Library + user-event):
  - carregamento e lista em ordem de horário;
  - hoje selecionado;
  - contagem por dia;
  - clique no dia;
  - dia vazio;
  - navegação de semanas e "Hoje";
  - filtros de profissional e de status;
  - busca sem acento;
  - busca sem resultado;
  - erro e "Tentar de novo".
- Funções puras: `week` (11), `format` (8), `filters` (15), `labels` (3).
- Total do web: 79 testes.

| Dependência                   | Onde      | Por quê                                                                       |
| ----------------------------- | --------- | ----------------------------------------------------------------------------- |
| `@tanstack/react-query`       | web       | cache e estados de carregamento e erro dos pedidos (stack pedida)             |
| `lucide-react`                | web       | ícones SVG consistentes; só os usados entram no bundle. Descartado: SVG à mão |
| `@testing-library/user-event` | web (dev) | simula clique e digitação como um usuário, com os eventos na ordem real       |

---

## Ajuste da F3 — Filtros com Select feito do zero (padrão do W3C)

Código em `apps/web/src/components/select/`.

### Por quê

- A lista aberta do `<select>` nativo não aceita estilo: no Windows ela sai com o visual do
  sistema, destoando do resto da tela.
- **Decisão:** um combobox "select-only" feito do zero, seguindo o exemplo do W3C (WAI-ARIA
  APG): <https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/>.
- **Descartado:**
  - `<select>` nativo com `appearance: none`: muda só a caixa fechada, a lista aberta continua a
    do sistema;
  - `appearance: base-select` (select customizável do CSS): só funciona no Chromium;
  - lib (Radix Select, Headless UI Listbox): o CLAUDE.md só libera Radix Dialog nos modais, e
    fazer à mão mostra o domínio do padrão, que é o centro do desafio.

### Como funciona

- O foco do DOM fica **sempre no combobox** (`div` com `role="combobox"` e `tabIndex=0`). A opção
  "em foco" é só visual e é anunciada ao leitor de tela pelo `aria-activedescendant`.
- O combobox tem `aria-labelledby` (o rótulo), `aria-controls` (a lista) e `aria-expanded`. O
  `aria-haspopup` não é necessário: no `role="combobox"` o valor implícito já é `listbox`.
- A lista (`role="listbox"`) fica sempre no DOM, para o `aria-controls` apontar para algo.
  Fechada, o atributo `hidden` a esconde da tela e do leitor de tela.
- `aria-selected="true"` marca a opção **escolhida** (o valor). O foco visual é outra coisa:
  navegar com as setas não muda o valor.
- Rolagem: o navegador não rola a lista sozinho com `aria-activedescendant`, então o componente
  chama `scrollIntoView` na opção ativa.

### Teclado (tabela do W3C)

- **Lista fechada:**
  - Enter, Espaço, ↓ ou Alt+↓: abre, com o foco visual na opção já escolhida;
  - ↑ ou Home: abre na primeira opção;
  - End: abre na última;
  - letra: abre na primeira opção que começa com ela.
- **Lista aberta:**
  - ↓ e ↑: andam uma opção, **sem dar a volta** (o padrão do W3C é parar na ponta);
  - Home e End: primeira e última opção;
  - PageUp e PageDown: pulam 10 opções;
  - Enter, Espaço ou Alt+↑: escolhem e fecham;
  - Esc: fecha sem mudar o valor;
  - Tab: escolhe, fecha e o foco segue para o próximo elemento.
- **Busca por letra (type-ahead):** letras digitadas em até 500 ms formam uma busca só ("re" →
  "Realizadas"). A mesma letra repetida passa para a próxima opção que começa com ela. A busca
  ignora acento ("nao" → "Não compareceu"). A lógica é uma função pura (`findTypeaheadIndex`),
  com teste.

### Mouse

- Clicar no combobox abre a lista; com ela aberta, fecha sem mudar o valor.
- Clicar numa opção escolhe e fecha. O `mousedown` da lista tem `preventDefault`, para o foco não
  sair do combobox antes do clique.
- Clicar no rótulo leva o foco ao combobox, como no `<label>` de um campo nativo.
- **Foco saindo com a lista aberta** (clique fora, por exemplo) escolhe a opção com o foco
  visual. É o que o exemplo do W3C faz ("o valor é definido quando o foco sai do combobox").
  Passar o mouse sobre as opções só muda a cor (hover), não o foco visual. Assim, quem abre com o
  mouse e clica fora não troca o valor sem querer.

### Visual

- A caixa segue os campos da tela (borda `slate-500`), com a seta própria, que gira ao abrir.
- A opção com foco visual tem fundo claro **e** contorno `teal-700` de 2 px, o mesmo anel de foco
  do resto da tela. Na primeira versão havia só o fundo claro; o screenshot mostrou que ele quase
  não se distingue do branco.
- A opção escolhida tem ✓ e peso maior.

### Outras mudanças

- O tipo genérico do `Select` (`T extends string`) devolve o tipo certo no `onChange`
  (`StatusFilter`, por exemplo). O `isStatusFilter`, que conferia o texto do `<select>` nativo,
  saiu.
- `normalizeText` foi para `lib/text.ts`, já que o componente não deve depender de
  `features/agenda`.
- `vitest.setup.ts` cria um `scrollIntoView` vazio: o jsdom não calcula layout nem rolagem.

### Testes

- 24 testes do `Select`, um para cada linha da tabela de teclado e para os atributos ARIA e o
  mouse.
- 6 testes do `findTypeaheadIndex`.
- Os testes da tela passaram a abrir o combobox e clicar na opção, como uma pessoa faria. Com o
  `<select>` nativo, esses dois testes falhavam: um RED legítimo antes da troca.

## Etapa F4 — Menu de ações (⋯) feito do zero

O menu segue o padrão **Menu Button** do W3C (WAI-ARIA APG), sem nenhuma lib de dropdown nem
de posicionamento.

### Organização

- `components/menu-button/menu-button.tsx`: o botão ⋯ e o menu, só a marcação e o visual.
- `use-menu-button.ts`: teclado, foco, abrir e fechar, clique fora.
- `use-menu-position.ts`: mede o botão e o menu e aplica a posição; reposiciona em scroll e
  resize.
- `menu-position.ts`: `computeMenuPosition(triggerRect, menuSize, viewport)`, a conta da
  posição. Função pura, com teste.
- `menu-navigation.ts`: qual é o próximo item habilitado (pulando os desabilitados, com volta).
  Função pura, com teste.
- O componente não sabe nada de consulta: recebe `label`, `items` (o mesmo formato do
  `getMenuActions`) e `onSelect(id)`.

### Foco de verdade nos itens (e não `aria-activedescendant`)

- **O quê:** com o menu aberto, o foco do DOM vai para o item (`element.focus()`). Todos os itens
  têm `tabIndex={-1}`: o foco chega neles pelo código, nunca pelo Tab. É a ideia do "roving
  tabindex" (o foco anda de item em item). Não precisa do `tabIndex={0}` no item ativo porque o
  Tab fecha o menu.
- **Por quê:**
  - O leitor de tela anuncia o item com foco sem depender do suporte a
    `aria-activedescendant`, que varia mais entre leitores e navegadores.
  - O anel de foco (`:focus-visible`) e a rolagem até o item vêm de graça do navegador.
  - Passar o mouse num item é só chamar `focus()` nele.
- **Alternativa descartada:** `aria-activedescendant` (o foco fica no menu e um atributo aponta o
  item ativo).
  - O W3C tem exemplos dos dois jeitos.
  - No `Select` dos filtros usei `aria-activedescendant` porque lá o padrão exige que o foco fique
    no combobox, e o "foco" na lista é só visual.
  - Aqui o menu é um popup que recebe o foco, então o foco real é o caminho mais simples.

### Itens desabilitados

- Continuam visíveis e lidos pelo leitor de tela: `aria-disabled="true"`. São **pulados pelas
  setas** e não executam com clique nem Enter. O W3C aceita os dois jeitos (focar ou pular);
  o desafio pede pular.
- O motivo aparece embaixo do rótulo, em texto menor ("Horário já passou"), e é a
  **descrição** do item (`aria-describedby`). O leitor lê, por exemplo: "Confirmar,
  indisponível, Horário já passou". O nome do item (`aria-labelledby`) é só o rótulo.
  - **Atualização na F8:** o axe acusou que o nome não contém todo o texto escrito no item
    (WCAG 2.5.3). Agora o nome é o texto do item, motivo incluído ("Confirmar Horário já
    passou"), sem descrição. Veja a etapa F8.
- **Alternativa descartada:** o motivo no `title`. Ele não aparece no toque nem no teclado, e só
  aparece no mouse depois de uma espera.
- Se **todos** estão desabilitados (consulta cancelada ou realizada), o foco vai para o próprio
  menu (`tabIndex={-1}`). Assim o leitor anuncia o menu, as setas não fazem nada e Esc fecha
  normalmente.

### Teclado

- **No botão ⋯:**
  - Enter, Espaço ou ↓: abrem e focam o primeiro item habilitado. O `preventDefault` evita que
    Enter e Espaço virem também um clique no botão, o que fecharia o menu logo depois.
  - ↑: abre e foca o último item habilitado.
- **No menu:**
  - ↓ e ↑: próximo e anterior item habilitado, com volta (do último para o primeiro).
  - Home e End: primeiro e último item habilitado.
  - Enter ou Espaço: executam o item, fecham o menu e devolvem o foco ao ⋯.
  - Esc: fecha e devolve o foco ao ⋯.
  - Tab e Shift+Tab: fecham. O foco volta ao ⋯ **sem** `preventDefault`, então o Tab do
    navegador segue a partir do botão (vai para o próximo elemento ou para o anterior).
    Sem isso, o Tab sairia do menu, que está no fim do `body` (portal), e iria para o fim da
    página.

### Mouse e toque

- Clique no ⋯ abre e foca o primeiro habilitado, como no exemplo do W3C. Clique de novo fecha.
- Passar o mouse num item habilitado leva o foco até ele (o destaque segue o mouse); num
  desabilitado, não.
- **Clique fora fecha.** O listener é de `click` no `document`, só enquanto o menu está aberto.
  Quando o `click` chega, o navegador já moveu o foco para onde a pessoa clicou:
  - clicou num lugar sem foco (fundo da página): o foco volta ao ⋯, como pede o desafio;
  - clicou noutro campo ou botão (a busca, por exemplo): o foco fica lá. Puxar de volta para o ⋯
    atrapalharia quem clicou. O exemplo do W3C chega no mesmo resultado.

### Só um menu aberto por vez

- **O quê:** é o próprio clique fora que garante. Clicar no ⋯ de outra consulta é um clique fora
  do menu aberto, que fecha. Pelo teclado não dá para chegar a outro ⋯ sem fechar o atual (Tab
  e Esc fecham). Leitor de tela que dispara só o `click`, sem `mousedown`, também fecha o
  primeiro: por isso o listener é de `click`.
- **Alternativa descartada:** uma variável de módulo com "o menu aberto agora", que fechava o
  anterior ao abrir outro. Cheguei a escrever, mas os testes passavam sem ela: era código
  repetindo o que o clique fora já faz. Saiu.

### Por que portal no `body`

- **O quê:** o menu é renderizado com `createPortal` direto no `body`, e só existe no DOM
  enquanto está aberto.
- **Por quê:**
  - Dentro da linha da lista, ele ficaria preso ao container. Qualquer ancestral com
    `overflow: hidden`/`auto` (a lista, um card, um modal) cortaria o menu.
  - Qualquer ancestral com contexto de empilhamento (`z-index`, `transform`, `opacity`) poderia
    deixá-lo por baixo de outra parte da tela.
  - Filho do `body`, com `position: fixed` e `z-50`, ele não depende de quem envolve o botão.
- **Custo:** a ordem do DOM deixa de ser a ordem visual. Por isso:
  - o foco é controlado à mão (abrir foca o item; Esc, Tab e escolher devolvem ao ⋯);
  - a ligação é explícita: o botão aponta o menu com `aria-controls` (só com ele aberto) e o
    menu é nomeado pelo botão (`aria-labelledby`).

### Posicionamento próprio

- **A conta (`computeMenuPosition`, pura):**
  - Abre embaixo do botão, com 4 px de folga.
  - Se não couber embaixo e couber em cima, vira para cima. Se não couber em nenhum dos dois,
    fica no lado com mais espaço.
  - Na horizontal, alinha a borda direita do menu com a do botão, porque o ⋯ fica no canto
    direito da linha. Se assim sair pela esquerda da tela, alinha pela esquerda do botão.
  - No fim, prende tudo dentro da tela com 8 px de margem.
  - Testes: embaixo, flip para cima, nenhum lado cabe, borda direita, borda esquerda e botão
    colado na esquerda.
- **Aplicando (`useMenuPosition`):**
  - `position: fixed`, com coordenadas da janela (as mesmas do `getBoundingClientRect`).
  - `top`/`left` escritos direto no `style` do menu, num `useLayoutEffect`. Ele roda depois de o
    menu entrar no DOM (dá para medir) e antes da pintura, então o menu não pisca no canto da
    tela.
  - Recalcula no `scroll` (com `capture`, para pegar também a rolagem de containers internos) e no
    `resize`.
  - A tela é `document.documentElement.clientWidth/clientHeight`: a área visível sem a barra de
    rolagem.
- **Alternativas descartadas:**
  - Guardar a posição num `useState`: re-renderizaria o componente a cada evento de scroll.
  - `position: absolute` com coordenadas do documento: precisaria somar `scrollX`/`scrollY` e não
    acompanharia containers com rolagem própria.
- Conferido no navegador de verdade: abre embaixo, vira para cima perto do fim da tela e, no
  celular (360 px), fica dentro das margens. O jsdom não calcula layout; nos testes do
  componente as medidas são simuladas.

### Na agenda

- Cada consulta tem o seu ⋯ com `aria-label="Ações da consulta de {paciente} às {hora}"`.
- Os itens vêm do `getMenuActions(consulta, agora)`, a regra pura do shared. A tela só marca
  "Cancelar" em vermelho (`danger`), por ser a ação que não se desfaz.
- O "agora" é lido **uma vez por render** da tela (`now()` injetado). "Hoje" e as regras do menu
  usam o mesmo instante.
  - Limitação: com a página parada, o menu só percebe que um horário passou no próximo render
    (qualquer clique ou atualização dos dados).
  - Não é furo: a API (a fake e a real) confere a regra de novo e recusa o que não vale mais.
- **Mutation (`useUpdateStatus`):** Confirmar, Cancelar, Realizada e Não compareceu chamam
  `api.updateStatus`.
  - Na resposta, a consulta é trocada no cache de todas as semanas carregadas
    (`setQueriesData`). A tela muda sem buscar a semana de novo.
  - Ainda não é otimista (a tela muda quando o servidor responde): isso é a etapa F6.
- **Falha:** aparece um aviso simples (`role="alert"`, "Não foi possível atualizar a consulta de
  X. Tente de novo."), e o status na tela continua o de antes. A API fake falha 15% das vezes;
  sem esse aviso a falha passaria em silêncio. Na F6 ele vira o toast com "Tentar de novo".
- **Remarcar** ainda não fazia nada nesta etapa. Ele passou a abrir o modal de data e horário na
  etapa F5 (parte 1, mais abaixo).

### Lint do React Compiler

- O `menu-button.tsx` desestrutura o retorno do `useMenuButton`
  (`const { open, buttonRef, ... } = useMenuButton(...)`).
- Com `menu.open`, `menu.buttonId` etc., a regra `react-hooks/refs` tratava o objeto inteiro como
  ref, porque ele contém refs, e acusava "ref lida durante o render".
- Separados, só `buttonRef` e `menuRef` são refs, e elas só vão para o atributo `ref`.

### Testes

- 8 testes do `menu-navigation` e 6 do `computeMenuPosition`.
- 26 testes do `MenuButton` com Testing Library + user-event:
  - ARIA fechado e aberto, e menu no portal;
  - abrir com Enter, Espaço, ↓, ↑ e clique;
  - ↓/↑ pulando desabilitados com volta, Home/End, hover;
  - fechar com Esc, Tab, Shift+Tab, clique fora (no fundo e num focável) e clique no ⋯;
  - escolher com Enter, Espaço e clique; desabilitado não executa;
  - todos desabilitados;
  - um menu por vez (com e sem `pointerdown`);
  - posição com medidas simuladas, reposicionando em scroll e resize.
- 3 testes novos na tela:
  - o menu mostra as 5 ações e o motivo das desabilitadas;
  - escolher "Marcar como realizada" muda o badge e devolve o foco ao ⋯;
  - falha da API mostra o aviso e mantém o status.
- Quebrei o código de propósito para ver os testes pegarem:
  - desligar o listener de clique fora derruba 4 testes;
  - devolver o foco ao ⋯ em todo clique fora derruba o teste do clique num focável.

## Etapa B4 — Concorrência (sem marcação dupla)

### O problema: checar e depois gravar não é atômico

- A marcação primeiro lê as consultas do horário (`checkSlot`) e só depois grava. Entre ler e
  gravar há uma janela.
- Dois pedidos para o mesmo horário, ao mesmo tempo, podem ler "livre" antes de qualquer um
  gravar. Aí os dois gravam. É a corrida do tipo "checa e depois age" (_check-then-act_).
- **Medido**, com um script descartável que apaga a constraint do banco de teste e dispara 20
  pedidos simultâneos para o mesmo horário:

  | Banco          | Respostas            | Linhas no banco |
  | -------------- | -------------------- | --------------- |
  | sem constraint | 19 ou 20 vezes 201   | 19 ou 20        |
  | com constraint | 1 vez 201, 19 de 409 | 1               |

  Só com a checagem em código, a agenda ficaria com quase 20 consultas no mesmo horário.

### O furo que a B4 fechou

- A constraint de exclusão existe desde a B2, mas o erro dela (`23P01`) não era tratado.
- Os pedidos que passavam pela checagem ao mesmo tempo que outro recebiam **500**. No primeiro
  teste (RED) dos 20 pedidos:
  - 1 foi criado (201);
  - 10 foram recusados pela checagem (409), porque chegaram depois da gravação;
  - **9 deram 500**: passaram pela checagem e só a constraint os barrou.
- **Agora:** o `bookAppointment` captura o erro do insert.
  - Se for `23P01`, devolve a mesma recusa da checagem (`SLOT_TAKEN`), e a rota responde 409
    "horário já ocupado".
  - Qualquer outro erro continua subindo e vira 500.
- Para quem marca, não importa quem barrou (a checagem ou a constraint): a resposta é a mesma.
- A frase vem de uma constante do shared (`SLOT_TAKEN`), usada pelo `checkSlot` e pela API. Assim
  os dois caminhos não têm como divergir.

### Por que constraint de exclusão

- **Fica no schema:** vale para todo mundo que grava. Isso inclui a API, o seed, um script, alguém
  no `psql` e as próximas rotas (remarcar, encaixe). Nenhum trecho de código precisa "lembrar" de
  proteger.
- **É atômica:** o Postgres confere no próprio `INSERT`/`UPDATE`. Se dois inserts conflitantes
  chegam juntos, o segundo espera o primeiro terminar e então falha com `23P01`.
- **Pega sobreposição parcial** (intervalos com `&&`), não só início igual.
- **Não precisa de retry:** a falha já é a resposta (409).
- Só esperam um pelo outro os pedidos que conflitam de verdade. Profissionais e horários
  diferentes seguem em paralelo.
- **Atualização na B7:** com muitos pedidos ao mesmo tempo, os que esperam podem esperar uns pelos
  outros, e o Postgres aborta alguns com deadlock. Isso apareceu quando a marcação passou a gravar
  numa transação (consulta e auditoria do encaixe). A correção, que trava a linha do profissional
  dentro da transação, está na etapa B7.

### Alternativas descartadas

- **`SELECT ... FOR UPDATE`:**
  - Trava linhas que **existem**. Horário livre não tem linha para travar (o problema do
    "fantasma"): os dois pedidos leem zero linhas, ninguém trava nada e os dois gravam.
  - Para funcionar, teria que travar outra linha, por exemplo a do profissional. Isso enfileira
    todas as marcações do profissional, mesmo sem conflito.
  - E todo caminho que grava consulta teria que lembrar de travar.
  - **Atualização na B7:** a trava na linha do profissional entrou depois, mas não como garantia.
    Ela só põe em fila os pedidos do mesmo profissional, para evitar deadlock. Quem garante que não
    há marcação dupla continua sendo a constraint.
- **Advisory lock** (`pg_advisory_xact_lock` por profissional): a mesma ideia, com os mesmos
  problemas. É uma convenção que todo código precisa seguir, e não protege contra SQL direto.
- **Transação `SERIALIZABLE`:**
  - O Postgres detecta o conflito e aborta uma das transações com erro `40001`. Isso exige um laço
    de nova tentativa.
  - Pode abortar transações sem conflito real.
  - Só protege se todo mundo usar esse nível.
- **`UNIQUE (professional_id, starts_at)`:** só pega início igual. Consulta às 10:00 (30 min) e
  procedimento às 10:15 (60 min) passariam os dois.

### Por que manter a checagem em código

- Ela dá o motivo certo (antecedência, expediente, bloqueio, ocupado) na ordem combinada. A
  constraint só sabe dizer "conflitou".
- No caso comum, sem pedidos simultâneos, é ela que responde. A constraint é a rede de segurança.

### Testes

- `apps/api/test/api/concurrency.test.ts`:
  - **20 pedidos em paralelo** (`Promise.all`) para o mesmo horário. Resultado esperado: 1 criado,
    19 recusados com 409 e o motivo, e 1 linha no banco, que é a do pedido que recebeu 201.
  - **Sobreposição parcial ao mesmo tempo:** consulta às 10:00 (10:00–10:30) e procedimento às
    10:15 (10:15–11:15). Resultado esperado: 1 criado, 1 recusado com 409, 1 linha.
- Os pedidos rodam no mesmo processo (`app.request`), mas as conexões com o banco são reais e
  simultâneas (o postgres.js abre até 10). A corrida acontece de verdade no Postgres, como provam
  os 500 do RED.
- Rodei os dois testes 5 vezes seguidas, sem falha. Eles não dependem de quem chega primeiro:
  em qualquer ordem, exatamente um entra.

## Etapa F5 (parte 1) — Modal de remarcar

Antes, escolher "Remarcar" no menu ⋯ não fazia nada. Agora abre um modal para escolher a nova
data e hora. As outras partes da F5 (filtros na URL e confirmação de cancelar) ficam para depois.

### Dependência nova: `@radix-ui/react-dialog`

- **Por quê:** um modal acessível precisa de várias coisas:
  - `role="dialog"` com título e descrição;
  - foco preso dentro dele (o Tab não escapa para a página);
  - Esc fecha;
  - o resto da página fica inerte para o leitor de tela.

  O Radix entrega tudo isso testado. O CLAUDE.md permite Radix Dialog nos modais, e ele está na
  stack da Analu. A regra "feito do zero" vale só para o menu ⋯.

- **Alternativa descartada:** o `<dialog>` nativo com `showModal()`. Ele faria quase tudo, mas o
  jsdom não implementa o `showModal()`, então o modal não teria testes de componente.

### A regra é uma função pura: `parseReschedule`

- **O quê:** `parseReschedule({ date, time }, { now, zone, currentStartsAt })` devolve
  `{ ok: true, startsAt }` (instante UTC) ou `{ ok: false, error }`. Fica em
  `features/agenda/reschedule.ts`, com 11 testes.
- **A data e a hora digitadas são do relógio da clínica**, não do navegador: o Luxon monta o
  instante com `zone: "America/Sao_Paulo"`.
  - 14:30 em São Paulo vira 17:30Z; o mesmo 14:30 em Manaus vira 18:30Z.
  - Os testes passam com o processo em `TZ=Asia/Tokyo` e em `TZ=UTC`.
- **Recusas, nesta ordem:**
  1. falta data ou hora;
  2. data que não existe (30/02);
  3. hora que não existe no fuso por causa do horário de verão;
  4. horário que já passou (começar em "agora" ou antes conta como passado, a mesma regra do
     menu);
  5. o mesmo horário que a consulta já tem.
- **Horário de verão:** na entrada do horário de verão, o relógio pula (em Nova York, de 02:00
  para 03:00). Quem digita 02:30 seria movido pelo Luxon para 03:30 sem avisar. Por isso a
  função confere se a data e a hora do resultado ainda são as digitadas. São Paulo não tem
  horário de verão desde 2019, mas a função recebe o fuso e o teste usa Nova York.
- **O que fica para o servidor:** expediente e conflito com outra consulta. A API fake confere o
  conflito e responde "horário já ocupado". A API real (B3) confere todas as regras do motor.

### O modal

- Abre com o nome do paciente no título e o horário atual na descrição, incluindo o fuso.
- Os campos já vêm preenchidos com a data e a hora atuais: quase sempre se muda só uma das duas.
- Campos nativos `type="date"` e `type="time"`: o celular abre o seletor do sistema.
- O erro dos campos (da `parseReschedule`) e a recusa do servidor aparecem dentro do modal, num
  `role="alert"`. O modal só fecha quando o servidor aceita.
- Enquanto a resposta não chega, o botão vira "Remarcando…" e fica desabilitado, para não
  mandar duas vezes.
- O botão de fechar se chama **"Voltar"**, não "Cancelar": numa tela de consultas, "Cancelar"
  seria confundido com cancelar a consulta.
- Remarcar volta o status para "Aguardando confirmação" (regra da API fake desde a F2): o novo
  horário precisa ser confirmado.

### Foco: abrir, fechar e quando o ⋯ some

- **Ao abrir**, o Radix leva o foco ao primeiro campo (a data).
- **Ao fechar**, o foco deveria voltar ao ⋯ que abriu o modal. Mas o Radix só devolve o foco ao
  `Dialog.Trigger`, e aqui quem abre é um item do menu, que já fechou.
  - **Solução:** o modal guarda quem tinha o foco quando abriu (`onOpenAutoFocus`: é o ⋯, porque
    o menu devolve o foco a ele antes de avisar a escolha) e devolve no `onCloseAutoFocus`.
  - Sem isso, o foco ia para o `body`. Tirar essa linha derruba 4 testes.
- **Quando a consulta muda de dia**, ela sai da lista, e o ⋯ dela some junto.
  - Esse bug apareceu no navegador de verdade, não no jsdom: o primeiro teste remarcava para o
    mesmo dia.
  - **Solução:** se o ⋯ não está mais na página (`isConnected` falso), o foco vai para o título do
    dia (`h2` com `tabIndex={-1}`).
  - Um aviso aparece acima da lista: "Consulta de X remarcada para segunda-feira, 21 de dezembro,
    às 09:00." Sem ele, a consulta simplesmente sumiria da tela.
  - O aviso fica numa região `aria-live="polite"` que está sempre na página. Assim o leitor de
    tela anuncia o texto quando ele aparece. Uma região criada já com o texto nem sempre é
    anunciada.
  - O aviso fica até a próxima ação do menu.

### Mutation e cache

- `useReschedule` chama `api.reschedule` e, na resposta, troca a consulta no cache, como o
  `useUpdateStatus`. Os dois ficam em `use-appointment-mutations.ts`, que antes se chamava
  `use-update-status.ts`, e dividem a função que mexe no cache.
- **Consulta que vai para outra semana:**
  - Ela continua guardada na lista da semana antiga, mas com a data nova. O filtro por dia já a
    tira da tela, e a contagem da faixa só conta os dias daquela semana.
  - A semana nova busca os dados de novo quando é aberta, porque os dados guardados contam como
    antigos (`staleTime` 0), e aí a consulta aparece lá.
  - Conferido no navegador: remarquei da segunda 14 para a segunda 21. A segunda 14 foi de 7
    para 6 consultas, e a consulta apareceu na segunda 21.
- A versão otimista, que muda a tela antes da resposta, é a F6.

### Testes

- 11 testes da `parseReschedule`: conversão de fuso (São Paulo e Manaus), campos vazios, data
  inválida, passado (um minuto antes, exatamente agora, um minuto depois), mesmo horário,
  horário de verão em Nova York e hora com segundos.
- 8 testes do `RescheduleDialog`:
  - título e descrição, e campos preenchidos;
  - foco no primeiro campo;
  - envio em UTC;
  - erro de passado sem envio;
  - erro do servidor;
  - botão desabilitado enquanto salva;
  - Esc e "Voltar" devolvendo o foco a quem abriu.
- 4 testes novos na tela:
  - remarcar no mesmo dia, com a lista em ordem e o foco no ⋯;
  - remarcar para outro dia, com contagens, aviso e foco no título;
  - recusa do servidor com o modal aberto;
  - fechar sem salvar.

## Teste do zero (clone limpo, como o avaliador)

Para garantir que o projeto roda fora da minha máquina, clonei o repositório público numa pasta
vazia e segui o "Como rodar" do README à risca:

- `bun install`;
- `docker compose up -d db`, com container e volume novos, só desse clone;
- `db:migrate` e `db:seed`;
- testes, lint, typecheck, Prettier e build;
- `bun run dev` e os exemplos de `curl` do README.

### Tudo funcionou, menos os testes na primeira vez

- O `bun install` não mudou nenhum arquivo versionado: o lockfile está em dia.
- Os `curl` do README responderam como o texto diz: disponibilidade 200, marcação 201, marcação
  repetida 409 "horário já ocupado", `/docs` 200 e o web redirecionando para `/agenda`.
- **Os testes da API caíram por tempo** na primeira execução. Reproduzi apagando o `analu_test`
  e rodando sem cache: "a beforeEach/afterEach hook timed out", e só 20 a 30 dos 52 testes chegavam
  a rodar. No meu dia a dia isso não tinha aparecido, em parte porque o Turborepo reaproveitava
  resultados do cache e nem rodava os testes de novo.

### A causa, medida

O `bun run test` da raiz roda os testes dos três pacotes **ao mesmo tempo**. Os testes do web
(Vitest com jsdom, vários processos) tomam a CPU e o disco. O Postgres roda dentro da VM do
Docker e fica muito mais lento:

| Operação no banco                 | Sozinha | Em paralelo com o web |
| --------------------------------- | ------- | --------------------- |
| criar o `analu_test` e migrar     | ~300 ms | 5.600 a 5.800 ms      |
| limpar as tabelas (`truncateAll`) | <110 ms | 2.800 a 3.900 ms      |

Os ganchos `beforeAll`/`beforeEach` que preparam o banco passavam do limite padrão do `bun test`
(5 s).

### A correção: um pacote por vez

- **O quê:** `"test": "turbo run test --concurrency=1"` no `package.json` da raiz.
- **Resultado:** 3 rodadas seguidas, sempre com o `analu_test` apagado e sem cache (`--force`):
  todas verdes, em 27 a 32 s no total.
- **Alternativas descartadas:**
  - Aumentar o timeout dos testes: esconderia a lentidão em vez de tirar a causa, e numa máquina
    mais lenta voltaria a falhar.
  - Preparar o banco no preload (`test/setup.ts`), fora dos ganchos com limite de tempo: resolve
    as migrations, mas não a limpeza das tabelas antes de cada teste, que também ficava lenta.
- O CI roda o mesmo `bun run test` e já passava; com a correção, ele também roda um pacote por vez.

### `apps/web/AGENTS.md` fica fora do Git

- **O quê:** o Next 16 cria `apps/web/AGENTS.md` toda vez que roda `next dev`. É um texto de
  instruções para assistentes de IA, não código do projeto. Ele entrou no `.gitignore`.
- **Por quê:** é gerado pela ferramenta, e não fui eu quem escreveu. Sem o ignore, ele aparece
  como arquivo novo no `git status` depois de cada `bun run dev`.
- **Alternativa descartada:** commitar o arquivo, como o próprio texto sugere. Também deixaria a
  árvore limpa, mas poria no repositório um texto que não faz parte da solução.

## Etapa F5 (parte 2) — Confirmação antes de cancelar

### O que faz

- Escolher "Cancelar" no menu ⋯ abre a pergunta "Cancelar a consulta de X às 14:30?", com "Consulta
  de quarta-feira, 3 de fevereiro. Essa ação não pode ser desfeita."
- Dois botões: "Voltar" e "Cancelar consulta" (vermelho). Só o segundo chama a API.
- Confirmar fecha o modal na hora e manda a mudança de status, pelo mesmo caminho das outras ações
  do menu.

### Padrão "alert dialog" do W3C, com o Radix Dialog

- **O quê:** o mesmo `@radix-ui/react-dialog` do modal de remarcar, com `role="alertdialog"` no
  conteúdo. É o papel que o W3C indica para um modal que interrompe a pessoa para confirmar algo
  importante.
- **Foco na opção segura:** "Voltar" vem primeiro no DOM, e o Radix foca o primeiro botão ao
  abrir. Um Enter apressado só fecha o modal (há teste para isso).
- **Clicar fora ou Esc** fecham como "Voltar": nada é cancelado.
- **Alternativa descartada:** `@radix-ui/react-alert-dialog`. Faria o mesmo (papel, foco) com uma
  dependência a mais, e o CLAUDE.md libera só o Radix Dialog.

### Foco ao fechar: um hook para os dois modais

- A lógica de devolver o foco ao ⋯ que abriu o modal saiu do modal de remarcar para
  `useReturnFocus`, porque agora são dois modais com a mesma necessidade.
- O caso novo: com o filtro "Aguardando confirmação", a consulta cancelada sai da lista, e o ⋯
  dela some junto. O foco vai para o título do dia, como na remarcação para outro dia.

### Testes

- **Modal (`cancel-dialog.test.tsx`, 6 testes):**
  - a pergunta com nome, horário e o aviso, como `alertdialog`;
  - foco começando em "Voltar";
  - Enter logo depois de abrir não cancela;
  - confirmar chama uma vez e devolve o foco;
  - Esc e "Voltar" fecham sem cancelar e devolvem o foco.
- **Tela (`agenda-screen.test.tsx`, 3 testes novos):**
  - confirmar cancela e devolve o foco ao ⋯;
  - "Voltar" não chama a API;
  - com o filtro de pendentes, a consulta sai da lista e o foco vai para o título do dia.
- O teste de falha da mudança de status passou a usar "Marcar como realizada": com "Cancelar"
  ele testaria também a confirmação.

## Etapa B6 — Fuso horário de verdade

### O que os testes novos provam

O motor já fazia toda conta com a zona da clínica (Luxon). Faltava provar com clínicas fora de
São Paulo e com o processo em outros fusos.

- **Motor (`packages/shared/src/availability/timezone.test.ts`, 7 testes):**
  - Clínica em `America/Manaus` (UTC-4): o expediente das 08:00 começa às 12:00 UTC.
  - Expediente noturno em Manaus, de quarta das 18:00 às 22:00: os horários das 20:00 em diante
    já são quinta em UTC, mas aparecem no dia de quarta.
  - Uma consulta gravada como `2027-02-04T00:00Z` ocupa as 20:00 de quarta.
  - O instante 01:00 UTC de quinta é 21:00 de quarta em Manaus, então vale o expediente de quarta.
  - Clínica fictícia em `America/New_York`, com um plantão de domingo das 00:00 às 06:00, nos
    dois dias de troca do horário de verão:
    - **14/03/2027**, quando o relógio pula das 02:00 para as 03:00: não há slot às 02:00 nem às
      02:30, e o slot das 01:30 termina às 03:00 do relógio novo;
    - **07/11/2027**, quando o relógio volta das 02:00 para a 01:00: 7 horas reais de plantão
      dão 14 slots, nenhum repetido, cada um começando onde o anterior termina. A consulta da
      primeira 01:00 não ocupa a segunda.
- **API (`apps/api/test/api/timezone.test.ts`, 3 testes):** a clínica dos testes é mudada para
  Manaus, com o banco de verdade.
  - A disponibilidade sai com offset `-04:00`.
  - `11:30Z` (07:30 em Manaus) é recusado como fora do expediente; em São Paulo seria 08:30 e
    passaria.
  - `21:30Z` (17:30 em Manaus) é aceito; em São Paulo seria 18:30 e seria recusado.

### A hora que se repete vira dois slots

- **O quê:** no dia em que o relógio volta, a clínica que atende das 00:00 às 06:00 trabalha 7
  horas de verdade. A 01:00 e a 01:30 aparecem duas vezes, com offsets diferentes (`-04:00` e
  `-05:00`).
- **Por quê:** o motor anda de slot em slot somando minutos ao instante (`start.plus({ minutes })`
  conta tempo real). Cada slot é um instante diferente, e o offset no ISO diz qual 01:00 é qual.
- **Alternativa descartada:** andar pelo relógio de parede ("01:00", "01:30", "02:00"...). Pularia
  uma hora inteira de atendimento no dia em que o relógio volta.

### Os testes pegam erro de verdade

Os testes novos passaram de primeira, porque o motor já estava certo. Para provar que eles
servem, quebrei o motor de propósito, com o processo em `TZ=UTC`:

| Quebra                                                      | Resultado                                     |
| ----------------------------------------------------------- | --------------------------------------------- |
| `atLocalTime` sem a zona da clínica (usa o fuso da máquina) | os 7 testes falham                            |
| slots andando pelo relógio de parede, e não por tempo real  | o teste de 07/11 falha: 12 slots em vez de 14 |

### Rodar em outro fuso no CI

- **O quê:** o CI roda `bun run test` duas vezes, com `TZ=UTC` e com `TZ=Asia/Tokyo`. Os testes do
  web também passam a rodar nos dois fusos.
- **`"env": ["TZ"]` na tarefa `test` do `turbo.json`:** sem isso, o `TZ` não entra na chave do
  cache do Turborepo. A segunda rodada repetiria o resultado guardado da primeira sem rodar nada
  (conferido: com o mesmo `TZ` dá "cache hit"; com outro, "cache miss" e os testes rodam).
- **Alternativa descartada:** um `--force` na segunda rodada. Funcionaria no CI, mas deixaria o
  cache errado na máquina de quem roda os testes trocando o `TZ`.
- Conferido antes do commit: a suíte inteira passa com `TZ=UTC` e com `TZ=Asia/Tokyo`.

## Etapa F6 — Atualização otimista, desfeita na falha

### O que faz

- Confirmar, Cancelar (depois da confirmação), Realizada e Não compareceu mudam o status na tela
  **na hora**, antes de a API responder. A contagem da faixa de dias muda junto, porque é
  calculada da mesma lista.
- Se a API falhar (a fake falha 15% das vezes), a consulta volta ao que era. Aparece o aviso "Não
  foi possível confirmar a consulta de X. A mudança foi desfeita.", com "Tentar de novo" e
  "Fechar aviso".

### Como (TanStack Query, `useUpdateStatus`)

- `onMutate`: cancela buscas da semana que estejam a caminho e troca a consulta no cache pela
  versão com o status novo. Cancelar as buscas evita que uma resposta antiga chegue depois e apague
  a mudança.
- `onError`: põe de volta **só a consulta que falhou**, na versão que a tela mostrava quando a ação
  foi escolhida, e avisa a tela (`onFailure`).
- `onSuccess`: troca pela consulta que o servidor devolveu, a versão gravada de fato.
- **Alternativas descartadas:**
  - Guardar uma cópia da lista inteira no `onMutate` e restaurá-la no erro, como no exemplo da
    documentação do TanStack: se duas mudanças estiverem esperando resposta e a primeira falhar,
    a restauração apagaria a segunda.
  - `invalidateQueries` no `onSettled`, buscando a semana de novo depois de cada mudança: a
    resposta já traz a consulta gravada, e a busca extra seria mais uma chamada que falha 15% das
    vezes.

### Remarcar não é otimista

- **O quê:** a remarcação continua esperando a API, com "Remarcando…" no botão do modal.
- **Por quê:** a API pode recusar por regra de negócio ("horário já ocupado"). Esperando, o motivo
  aparece dentro do modal, com a pessoa ainda escolhendo o horário. Otimista, o modal fecharia, a
  consulta pularia para o horário novo e depois voltaria, e a pessoa teria que abrir tudo de novo.

### O aviso de falha

- Uma região `role="status"` fica sempre na página, mesmo vazia. Quando o aviso aparece dentro
  dela, o leitor de tela anuncia sem tirar o foco do que a pessoa estava fazendo.
- **Não some sozinho:** tem botões, e quem usa teclado ou leitor de tela precisa de tempo para
  chegar até eles.
- "Tentar de novo" manda a mesma mudança outra vez, de novo otimista. "Fechar aviso" só fecha.
  Nos dois casos, o botão clicado some com o aviso, então o foco vai para o título do dia em vez
  de se perder no `body`.
- O texto muda conforme a ação (`statusChangeFailure`, função pura com teste): "confirmar a
  consulta de X", "cancelar a consulta de X", "marcar a consulta de X como realizada", "registrar a
  falta de X".
- Os botões do aviso têm 44 px de altura, o alvo de toque mínimo.

### Testes

- **Tela (`agenda-screen.test.tsx`):** a API do teste devolve uma promessa que o próprio teste
  resolve ou rejeita (`deferred`). Assim dá para olhar a tela no meio do caminho:
  - o status novo aparece antes da resposta;
  - na falha, o status volta, o aviso aparece, "Tentar de novo" chama a API outra vez e acerta, e
    o foco vai para o título do dia;
  - "Fechar aviso" não chama a API de novo;
  - a contagem do dia cai na hora (cancelando com o filtro de pendentes).
- **Mensagem (`labels.test.ts`):** o texto de cada uma das 4 mudanças.
- **Quebrando de propósito:**
  - sem a troca no `onMutate`, 3 testes falham;
  - sem o desfazer no `onError`, 2 testes falham.
- O teste do carregamento passou a achar o texto "Carregando consultas…" dentro de um
  `role="status"`, porque agora há duas regiões com esse papel na tela.

## Etapa F5 (parte 3) — Dia, filtros e busca na URL

### O que faz

- O dia selecionado, o profissional, o status e a busca ficam na URL, por exemplo
  `/agenda?dia=2027-02-01&profissional=prof-rafael&status=confirmed&busca=ana`.
- Recarregar a página mantém a tela, e o link pode ser enviado a outra pessoa.
- O "voltar" do navegador desfaz a última troca de dia ou de filtro.

### Dependência nova: `nuqs`

- **O quê:** `nuqs` 2.10, a mesma biblioteca que o CLAUDE.md lista na stack. Aceita o Next 14.2 em
  diante e o React 19, conferido nas `peerDependencies` antes de instalar.
- **Por quê:**
  - Cuida do que daria trabalho fazer à mão com o `useSearchParams` e o `router.push` do Next:
    - ler e validar cada parâmetro (parsers);
    - tirar da URL o valor padrão;
    - juntar várias mudanças numa atualização só;
    - escolher, a cada mudança, entre criar entrada no histórico ou trocar a atual.
  - Tem um adaptador de testes (`nuqs/adapters/testing`) que simula a URL no Vitest.
- **Alternativa descartada:** `useSearchParams` + `router.push` à mão. Daria para fazer, mas eu
  teria que escrever e testar a validação, o histórico e a remoção dos valores padrão, que o
  `nuqs` já resolve.

### Como (`useAgendaUrlState`)

- **Nomes:** em inglês no código, em português na URL (`urlKeys`): `dia`, `profissional`,
  `status`, `busca`. A recepção lê a URL, o código segue a regra do projeto.
- **Validação do que vem da URL:**
  - `dia` só vale se for uma data que existe no calendário (`isCalendarDate`, função pura com
    teste). "2027-02-31" ou "ontem" voltam para hoje.
  - `status` só aceita as opções do filtro (`parseAsStringLiteral` com os valores de
    `STATUS_FILTER_OPTIONS`); qualquer outro texto vira "Todos".
  - Um profissional que não existe (de um link antigo, por exemplo) vira "Todos" quando a lista
    de profissionais chega. Sem isso, a agenda apareceria vazia sem motivo visível. Enquanto a
    lista carrega, vale o que está na URL, para o filtro não piscar "Todos".
- **O que fica fora da URL:**
  - "Hoje": um link sem `dia` abre no hoje de quem o abre. Clicar em "Hoje" (ou no dia de hoje)
    tira o `dia` da URL.
  - "Todos" e a busca vazia: o `nuqs` tira o valor padrão da URL.
- **Histórico:**
  - Trocar de dia, de semana ou de filtro cria uma entrada nova (`history: "push"`), e o "voltar"
    desfaz.
  - A busca troca a entrada atual (`history: "replace"`). Senão, cada letra digitada viraria um
    "voltar".
- **Adaptador:** `NuqsAdapter` (do Next App Router) no `providers.tsx`, em volta do
  `QueryClientProvider`.

### Testes

- **`week.test.ts`:** `isCalendarDate` aceita datas reais (inclusive 29/02/2028) e recusa
  31/02, 29/02 em ano comum, data sem os zeros, data com hora, texto e vazio.
- **`agenda-screen.test.tsx`** (o `renderAgenda` envolve a tela no `NuqsTestingAdapter`, com a URL
  inicial e um espião das atualizações):
  - abre no dia, no status e na busca da URL;
  - escolher dia e profissional grava na URL com `push`, e a busca grava com `replace`; "Hoje" e
    "Todos" tiram os parâmetros;
  - dia, status e profissional inválidos na URL são ignorados.
- **No navegador de verdade** (Edge headless, servidor de desenvolvimento):
  - abrir `?dia=2026-12-16&status=confirmed` mostra a quarta e o filtro "Confirmadas";
  - clicar na terça muda a URL para `dia=2026-12-15`;
  - "voltar" volta para a quarta, e "avançar" vai de novo para a terça;
  - recarregar mantém a terça e o filtro;
  - "Hoje" tira o `dia` da URL.

## Etapa F7 — Layout no celular

Ponto de partida, olhando a tela em 360 px:

- **Funcionava:** filtros empilhados, cada consulta em bloco (hora à esquerda; nome, serviço e
  status empilhados; ⋯ à direita), menu ⋯ dentro da tela.
- **Problemas:**
  - os 7 dias espremidos, com uns 41 px de largura cada;
  - nomes cortados com "…" (o profissional sumia);
  - botões e campos com 32 a 40 px de altura.

### Faixa de dias que rola de lado

- **O quê:** abaixo de 640 px (`sm`), a faixa vira uma fileira que rola na horizontal e para em
  cada dia (`snap-x`). Cada dia mede 48 px ou mais. A partir de `sm`, volta a grade de 7 colunas.
- **O dia selecionado sempre aparece inteiro:** quando ele muda (clique, troca de semana, URL,
  "voltar"), um efeito no `DayStrip` rola **só a faixa** até ele.
  - A conta é uma função pura, `scrollLeftToReveal`, com 5 testes: já visível, escondido à
    direita, escondido à esquerda, cortado só um pouco e o primeiro dia sem rolar para trás do
    começo.
  - **Alternativa descartada:** `element.scrollIntoView()`. Rola também a página: depois de um
    "voltar" com a página rolada para baixo, ela pularia para a faixa.
- **Anel de foco:** um contêiner que rola corta o que passa da borda dele, e o anel de foco fica
  4 px para fora do botão. A faixa tem `p-1` (folga para o anel) e `-m-1` (para não sair do
  lugar). A conta de rolagem usa a mesma folga.
- **Por que rolar, e não espremer:** a semana inteira cabia em 360 px, mas com alvos de 41 px. Em
  320 px (ou com zoom), ficariam ainda menores. Rolando, o dia cortado na borda mostra que há mais
  para o lado.

### Alvos de toque de 44 px

- Botões, campos, setas da semana, o gatilho do `Select` e o ⋯ passam a ter 44 px no celular e
  40 px a partir de `sm`, onde o ponteiro é o mouse.
- Os botões do aviso de falha já tinham 44 px.

### Textos que quebram linha

- No celular, o nome do paciente e o "serviço · profissional" quebram linha em vez de cortar com
  "…". A partir de `sm` há espaço, e o corte em uma linha continua.
- **Cards:** cada consulta já vira um bloco empilhado no celular. Mantive a lista com divisórias
  em vez de cartões separados: separá-los só gastaria espaço vertical, sem mostrar nada a mais.

### O aviso de falha no celular

- Em 360 px o texto fica em cima e os botões embaixo, à direita.
- **O aviso não cobre a lista:** ele fica fixo no pé da tela. Enquanto está aberto, a página ganha
  espaço embaixo (`pb-40`). Sem isso, a última consulta (e o ⋯ dela, quando recebe o foco)
  poderia ficar escondida atrás do aviso.

### Conferido no navegador (Edge headless, celular de 360 px)

- **Faixa:** rola de lado. Abrindo com o domingo selecionado, ela rola sozinha até ele.
- **Nomes:** "Dr. Rafael Fictício" quebra linha em vez de cortar.
- **Menu ⋯** da última consulta, no fim da tela: abre para cima, dentro das margens.
- **Confirmação de cancelar:** cabe na tela, com os botões de 44 px.
- **Aviso de falha** (API fake com 50% de falha, até uma confirmação falhar): a consulta volta para
  "Aguardando confirmação". Com a página rolada até o fim, a última consulta termina em 479 px e o
  aviso começa em 510 px.
- **Desktop (1280 px):** continua com a grade de 7 dias e controles de 40 px.
- O jsdom não calcula layout, então nada disso entra nos testes automáticos. Isso fica para o e2e
  (F8).
  - **Atualização na F8:** o e2e roda numa tela de desktop. O layout do celular continua
    conferido à mão.

## Etapa B7 — Encaixe

### O que é

- O `POST /appointments` aceita `override: { reason, createdBy }`.
- Com ele, a marcação ignora as regras 1 a 3: antecedência e horizonte, expediente, bloqueio.
- A regra 4 continua: em cima de outra consulta, 409 "horário já ocupado".
- Grava na consulta `is_override = true`, `override_reason` e `created_by`, e uma linha no
  `audit_log`:
  - `actor`: quem fez (o `createdBy`);
  - `occurred_at`: quando, pelo relógio injetado (nos testes, o "agora" fixo);
  - `action`: `"appointment.override"`, e `entity_id`: o id da consulta;
  - `details`: o motivo, o profissional, o início e o fim.
- A disponibilidade pública não muda. O encaixe ocupa o horário dele, como qualquer consulta, mas
  não abre horário para ninguém.

### Decisões

- **A sobreposição continua proibida.**
  - **Por quê:** o encaixe existe para a clínica atender fora das regras da agenda (num domingo,
    na hora do almoço). Não existe para atender duas pessoas ao mesmo tempo. E a constraint do
    banco barraria de qualquer jeito.
  - **Alternativa descartada:** deixar o encaixe sobrepor. Exigiria abrir uma exceção na
    constraint (`WHERE NOT is_override`), e a garantia contra marcação dupla deixaria de valer
    justamente nos encaixes.
- **A regra fica no `checkSlot`, com `isOverride`.**
  - **Por quê:** a ordem das regras continua num lugar só. No encaixe, as três primeiras não
    rodam e só a sobreposição é checada. Continua função pura, testada sem banco.
  - **Alternativa descartada:** a API chamar só a checagem de sobreposição quando houver encaixe.
    A regra ficaria espalhada entre o shared e a API, e a API teria de saber quais regras existem.
- **`createdBy` vem no corpo do pedido.**
  - **Por quê:** a API não tem login, e é o que a etapa pede.
  - **Limitação:** hoje quem chama pode escrever qualquer nome. Com autenticação, o autor viria do
    usuário logado, e não do corpo.
- **O motivo precisa de pelo menos 5 caracteres, contados sem os espaços das pontas.** Cinco
  espaços dão 400. O máximo é 500, para ninguém gravar um texto enorme numa tabela que nunca é
  limpa.
- **Consulta e auditoria na mesma transação.**
  - **Por quê:** se a auditoria falhar, a consulta também não entra. Não pode existir encaixe sem
    o registro de quem fez e por quê.
  - **Alternativa descartada:** gravar a auditoria depois, fora da transação. Uma falha entre os
    dois inserts deixaria um encaixe sem registro.
- **O `audit_log` não guarda o nome do paciente.**
  - **Por quê:** a tabela só recebe insert e nunca muda. Um dado pessoal gravado ali não poderia
    ser apagado depois, se o paciente pedir (LGPD). O `entity_id` já liga o registro à consulta.
  - O teste confere os `details` exatos, então o nome não volta sem alguém perceber.

### O deadlock que a transação criou

- **O que apareceu:** com a transação, os testes da API falharam numa rodada com
  `deadlock detected` (erro `40P01`), "while checking exclusion constraint", e o teste estourou
  o limite de 5 s.
- **Medido**, rodando `override.test.ts` e `concurrency.test.ts` várias vezes seguidas:

  | Versão                                                | Rodadas com falha | Observação                                                     |
  | ----------------------------------------------------- | ----------------- | -------------------------------------------------------------- |
  | insert sozinho, sem transação (antes da B7)           | 0 de 15           | só `concurrency.test.ts`; 1,1 a 1,5 s por rodada               |
  | transação, sem trava                                  | 9 de 15           | falhou até o teste antigo dos 20 pedidos; rodadas de 10 a 17 s |
  | transação que começa travando a linha do profissional | 0 de 30           | nas 15 rodadas medidas teste a teste, nenhum passou de 0,41 s  |

- **Por que acontece:**
  - O Postgres confere a constraint de exclusão logo depois de pôr a linha nova no índice. Se
    acha uma linha conflitante de uma transação ainda aberta, espera essa transação terminar.
  - Com vários pedidos ao mesmo tempo, A pode esperar B enquanto B espera A. O Postgres percebe
    depois de 1 s (`deadlock_timeout`) e aborta um deles com `40P01`.
  - O código só tratava o `23P01`, então o abortado virava 500.
  - Com a transação, a vencedora fica aberta por mais tempo (o insert da auditoria e o `COMMIT`),
    e mais pedidos se acumulam esperando. Sem transação, isso não apareceu em 15 rodadas.
- **A correção:** a transação começa com `SELECT ... FROM professionals WHERE id = ... FOR UPDATE`
  (`lockProfessional`).
  - O segundo pedido para o mesmo profissional espera o primeiro terminar antes de inserir.
  - Quando ele insere, a consulta do primeiro já está gravada: a constraint responde `23P01` na
    hora, e a API devolve 409.
- **O que muda em relação à B4:**
  - A B4 descartou travar o profissional como garantia. Continua descartado: a garantia é a
    constraint, que protege até quem grava sem passar pela trava.
  - O custo que a B4 apontou existe: marcações do mesmo profissional entram em fila, mesmo sem
    conflito. A fila dura o tempo da transação, alguns milissegundos. Profissionais diferentes
    seguem em paralelo.
- **Alternativas descartadas:**
  - **Tratar o `40P01` como 409:** a resposta ficaria certa, mas cada deadlock custa 1 s de
    espera, e eles se encadeiam. Foram as rodadas de 10 a 17 s, com testes passando de 5 s.
  - **Repetir a transação depois do deadlock:** o mesmo segundo de espera antes de cada nova
    tentativa, mais um laço para explicar.
  - **Gravar a auditoria fora da transação:** voltaria ao insert sozinho, mas uma falha entre os
    dois inserts deixaria um encaixe sem registro.

### Testes

- **Regra pura (`check-slot.test.ts`, 8 testes novos):**
  - o encaixe é aceito antes da antecedência mínima, depois do horizonte, no domingo, na hora do
    almoço, no Carnaval e na reunião (bloqueio de meio período);
  - o encaixe em cima de outra consulta é recusado;
  - sem `isOverride`, nada muda.
- **API (`apps/api/test/api/override.test.ts`, 12 testes):**
  - **Domingo com encaixe:** 201 com `isOverride`, motivo e autor, e uma linha de auditoria
    conferida campo a campo.
  - **O mesmo pedido sem encaixe:** 422, sem nenhuma auditoria.
  - **Antecedência, Carnaval e almoço com encaixe:** 201.
  - **Encaixe em cima de outra consulta:** 409, sem nenhuma auditoria.
  - **10 encaixes simultâneos no mesmo horário:** 1 de 201, 9 de 409 e 1 linha de auditoria (foi
    este teste que mostrou o deadlock).
  - **400 sem auditoria:** sem motivo, com motivo curto, com motivo só de espaços e sem autor.
  - **A disponibilidade do dia** continua com os mesmos 16 horários depois de um encaixe no almoço.

### Os testes pegam erro de verdade

Quebrei o código de propósito, uma coisa de cada vez:

| Quebra                                               | Resultado                                                                               |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| o domínio não repassa o `isOverride` ao `checkSlot`  | 5 testes da API falham (422 no lugar de 201)                                            |
| no encaixe, o `checkSlot` pula também a sobreposição | o teste da regra pura falha; os da API passam, porque a constraint barra a sobreposição |
| a auditoria não é gravada                            | 2 testes falham                                                                         |
| o motivo não é gravado na consulta                   | 1 teste falha                                                                           |
| o motivo sem o `trim`                                | o teste dos cinco espaços falha                                                         |
| a transação sem a trava do profissional              | 9 de 15 rodadas falham com deadlock (tabela acima)                                      |

A segunda linha mostra as duas camadas trabalhando: se a regra pura errar, o banco ainda segura;
o teste da regra pura existe para o erro não passar despercebido.

Conferido antes do commit:

- a suíte inteira com `TZ=UTC` e com `TZ=Asia/Tokyo` (shared 80, API 67, web 205), além de lint,
  typecheck e formatação;
- o exemplo de `curl` do README, rodado no banco de teste com o relógio real: 422 sem `override`,
  201 com ele, 409 ao repetir e 400 com motivo curto.

## Etapa F8 — Fuso no front, e2e só com teclado e axe

### Fuso no front

- O front já calculava dia, semana, "hoje" e "já passou" no fuso da clínica, e o CI já roda os
  testes do web com a máquina em `TZ=UTC` e em `TZ=Asia/Tokyo` (etapa B6).
- **Teste novo:** uma consulta às 22:30 de segunda em São Paulo, que já é terça em UTC (e 10:30 de
  terça em Tóquio). Ela aparece na segunda, com "22:30" no nome do ⋯; a segunda conta 1 consulta e
  a terça, 0.
- O teste passou de primeira, porque o front já estava certo. Quebrando de propósito, com
  `TZ=Asia/Tokyo`:

  | Quebra                               | Resultado                                   |
  | ------------------------------------ | ------------------------------------------- |
  | o dia da consulta no fuso da máquina | o teste falha: a consulta some da segunda   |
  | a hora formatada no fuso da máquina  | o teste falha: o ⋯ não se chama "... 22:30" |

### O foco que se perdia com o filtro de status

- **O que apareceu:** o roteiro da etapa filtra por status e depois muda o status pelo ⋯. Com o
  filtro ligado, a consulta que muda de status sai da lista. O menu devolvia o foco ao ⋯, o ⋯
  sumia junto com a consulta, e o foco caía no `body`: quem usa teclado ou leitor de tela perdia o
  lugar na página. Os modais já tratavam esse caso (`fallbackFocusRef`); a ação direta do menu,
  não.
- **Agora:**
  - o foco vai para o título do dia (o mesmo destino dos modais);
  - um aviso diz o que mudou e por quê: "Consulta de Marcos Barros marcada como realizada. A
    consulta saiu da lista por causa do filtro de status." Ele fica na região `aria-live` que já
    existia, então o leitor de tela anuncia;
  - o aviso aparece junto com a mudança (a tela é otimista). Se a API falhar, a consulta volta e o
    aviso some;
  - cancelar com o filtro ligado ganha o mesmo aviso.
- **Alternativas descartadas:**
  - **manter a consulta na lista até trocar o filtro:** a lista mostraria uma consulta que não
    bate com o filtro, e a tela precisaria de mais um estado;
  - **mandar o foco para o próximo ⋯:** pode não existir (a consulta era a única ou a última), e o
    aviso ficaria longe do foco.
- **Testes:** com o filtro, a ação direta tira a consulta da lista, avisa e põe o foco no título;
  se a mudança falhar, o aviso some. Sem a linha que move o foco, o teste de componente e o e2e
  falham.

### O e2e

- **Configuração (`apps/web/playwright.config.ts`):**
  - Chromium com `timezoneId: "Asia/Tokyo"`, 12 horas à frente da clínica;
  - build de produção (`next build` + `next start`) na porta 3100, para não brigar com o
    `next dev` na 3000;
  - API fake sem falhas sorteadas (`NEXT_PUBLIC_FAKE_API_FAILURE_RATE=0`): o teste precisa dar o
    mesmo resultado toda vez;
  - sem nova tentativa automática (`retries: 0`): teste que falha precisa aparecer.
- **Relógio:** `page.clock.setFixedTime` na quarta, 03/02/2027, às 15:00 de São Paulo. Em Tóquio
  já é quinta, 03:00: se a tela usasse o fuso do navegador, "hoje" seria quinta. O `setFixedTime`
  para o `Date.now` e deixa os timers rodando (a latência da API fake usa `setTimeout`).
- **Dados conhecidos:** a API fake gera as consultas a partir da seed e do "agora". Com o relógio
  parado, são sempre as mesmas: na segunda, 25/01, há duas confirmadas que já passaram (Gabriela
  Souza às 10:00 e Marcos Barros às 15:00). No menu delas, Confirmar fica desabilitado.
- **Só teclado:** a página só recebe `page.keyboard.press`. Para chegar a um elemento, o teste
  aperta Tab (ou Shift+Tab) até o foco chegar nele, com um limite de 30 toques.
- **O roteiro**, um `test.step` por passo:
  1. hoje é quarta (o título e o `aria-current="date"`), mesmo com o navegador na quinta;
  2. Tab até "Semana anterior" e Enter: semana de 25 a 31 de janeiro;
  3. Tab até a segunda, 25, e Enter;
  4. Shift+Tab até o filtro de status, que é escolhido com Enter, Home, setas e Enter:
     "Confirmadas" deixa duas consultas;
  5. Tab até o ⋯ da última (Marcos Barros) e Enter. O foco vai para Remarcar, porque Confirmar
     está desabilitado. ↑ pula o Confirmar e dá a volta até "Marcar como não compareceu"; ↑ de
     novo, "Marcar como realizada"; Enter;
  6. a consulta sai da lista de confirmadas, o aviso aparece e o foco está no título do dia;
  7. de volta a "Todos", Marcos Barros aparece como Realizada;
  8. Tab até o ⋯ da Gabriela, Enter e Esc: o menu fecha e o foco volta ao ⋯ dela;
  9. ↑ no ⋯ abre o menu no último item habilitado; Enter marca a falta, e o foco volta ao ⋯.
- **Diferença do roteiro da etapa:** ele pede para conferir, depois de filtrar e mudar o status,
  que o foco voltou ao ⋯. Com o filtro ligado, o ⋯ sai da tela junto com a consulta, então o teste
  confere o aviso e o foco no título. A volta do foco ao ⋯ é conferida no passo 9, sem filtro.

### axe

- O axe roda em quatro momentos: tela carregada, menu ⋯ aberto, confirmação de cancelar e modal
  de remarcar. O teste falha com qualquer violação séria ou crítica.
- **O que ele achou na primeira rodada:** `label-content-name-mismatch` (séria). É a WCAG 2.5.3 (Label in Name; regra ACT 2ee8b8); no axe 4.14 ela não é experimental. Quem
  usa comando de voz fala o que vê, e o nome precisa conter esse texto.
  - **Faixa de dias:** o botão mostrava "QUA 3 3 consultas" e se chamava "quarta-feira, 3 de
    fevereiro, 3 consultas". Agora o nome é o texto do botão, "qua 3, 3 consultas", e a data por
    extenso vira a descrição (`aria-describedby`): o leitor de tela ainda ouve a data completa.
  - **Itens desabilitados do menu:** o motivo ("Horário já passou") está escrito no item, mas era
    só a descrição. Agora o nome é o texto do item inteiro: "Confirmar Horário já passou".
  - Nos dois casos, um `{" "}` entre os pedaços de texto separa as palavras no nome. No layout em
    coluna (flex), ele não aparece.
- **Alternativa descartada:** desligar a regra ou filtrá-la no teste. O teste ficaria zerado sem
  corrigir nada, e quem usa comando de voz continuaria sem conseguir falar o nome do dia.
- **O que sobrou (aceito):** uma violação moderada, `region` (boas práticas), só com o menu aberto.
  O menu fica num portal no `body`, fora do `<main>`. É de propósito desde a F4: no `body`, nenhum
  `overflow` corta o menu. Ele é ligado ao botão (`aria-controls`) e só existe enquanto está
  aberto.
- Com o Select de status aberto, conferi uma vez com um teste temporário: nenhuma violação.

### Dependências novas

- **`@playwright/test`:** roda o e2e num navegador de verdade, com fuso (`timezoneId`) e relógio
  (`page.clock`) controlados pelo teste. Já estava na stack combinada no `CLAUDE.md`.
- **`@axe-core/playwright`:** roda o axe dentro da página aberta pelo Playwright. A etapa pede o
  axe pelo nome.
- O navegador não vem com o `bun install`. Na primeira vez:
  `cd apps/web && bunx playwright install chromium`. No CI, `--with-deps` instala também as
  bibliotecas do sistema.

### CI

- Um job à parte, `e2e`, sem Postgres (o front usa a API fake). Se falhar, o trace vai como
  artefato, para abrir com `npx playwright show-trace`.
- Não consegui ver o CI rodar daqui. Ele roda no próximo push.

### Os testes pegam erro de verdade

Quebrei o código de propósito e rodei o e2e de novo, uma quebra de cada vez:

| Quebra                                           | Resultado no e2e                                      |
| ------------------------------------------------ | ----------------------------------------------------- |
| sem a linha que move o foco para o título        | falha: o título não recebe o foco                     |
| "hoje" no fuso do navegador                      | falha: o título mostra "quinta-feira, 4 de fevereiro" |
| o menu abre no primeiro item, mesmo desabilitado | falha: Remarcar não recebe o foco                     |
| antes da correção do nome dos dias (1ª rodada)   | falha: o axe acusa os 7 botões da faixa               |

Conferido antes dos commits:

- os 2 testes e2e passando (22 e 32 s nas duas últimas rodadas, contando o build);
- a suíte de unidade do web com `TZ=Asia/Tokyo` e com `TZ=UTC` (212 testes), além de lint,
  typecheck e formatação.
