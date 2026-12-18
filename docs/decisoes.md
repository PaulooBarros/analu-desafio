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
