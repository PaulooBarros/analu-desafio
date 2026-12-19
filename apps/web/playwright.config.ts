// Testes end-to-end: a agenda de verdade (build de produção) num Chromium de verdade.
import { defineConfig, devices } from "@playwright/test";

// Porta própria, para não brigar com o `next dev` (3000) aberto na máquina.
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  // Teste que falha precisa aparecer, não ser escondido por uma nova tentativa.
  retries: 0,
  // No CI, um test.only esquecido faz a suíte falhar em vez de pular os outros testes.
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Quando um teste falha, guarda o passo a passo (DOM, rede, console) em test-results/.
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium-tokyo",
      use: {
        ...devices["Desktop Chrome"],
        // Navegador 12 horas à frente da clínica (São Paulo): uma conta feita no fuso do
        // navegador erra o dia.
        timezoneId: "Asia/Tokyo",
        locale: "pt-BR",
      },
    },
  ],
  webServer: {
    // Build de produção: é o que vai ao ar, sem as ferramentas que o `next dev` põe na página.
    command: `bun run build && bunx next start --port ${PORT}`,
    url: `http://localhost:${PORT}/agenda`,
    timeout: 180_000,
    // API fake sem falhas sorteadas: o teste precisa dar o mesmo resultado toda vez.
    env: { NEXT_PUBLIC_FAKE_API_FAILURE_RATE: "0" },
  },
});
