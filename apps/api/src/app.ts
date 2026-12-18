import { Scalar } from "@scalar/hono-api-reference";
import type { Clock } from "./clock";
import type { Db } from "./db/client";
import { appointmentRoutes } from "./routes/appointments";
import { availabilityRoutes } from "./routes/availability";
import { createRouter } from "./routes/router";

export interface AppDependencies {
  db: Db;
  clock: Clock;
}

/**
 * Monta o app com as dependências injetadas (banco e relógio), sem subir servidor:
 * os testes chamam app.request() direto, com o banco de teste e um relógio fixo.
 */
export function createApp(deps: AppDependencies) {
  const app = createRouter();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.route("/", availabilityRoutes(deps));
  app.route("/", appointmentRoutes(deps));

  // OpenAPI gerado a partir dos schemas Zod das rotas, e a página de docs (Scalar) que o lê.
  app.doc("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "API da agenda — desafio Analu",
      version: "0.1.0",
      description: "Disponibilidade e marcação de consultas. Dados fictícios.",
    },
  });
  app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: "API da agenda" }));
  // Quem abre só http://localhost:3333 cai na documentação, em vez de um 404.
  app.get("/", (c) => c.redirect("/docs"));

  // Erro inesperado: registra no log e responde 500 sem vazar detalhes internos.
  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: "INTERNAL_ERROR" }, 500);
  });

  return app;
}
