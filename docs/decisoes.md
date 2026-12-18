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
