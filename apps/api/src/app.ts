import { Hono } from "hono";

// Monta o app sem subir servidor: assim os testes chamam app.request() direto.
// Nas próximas etapas recebe as dependências injetadas (db, clock).
export function createApp() {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  return app;
}
