import { OpenAPIHono } from "@hono/zod-openapi";

/**
 * Cria um roteador com a resposta padrão de validação: quando a query, os params ou o body
 * não passam no schema Zod, responde 400 com a lista do que está errado.
 */
export function createRouter() {
  return new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: "VALIDATION_ERROR" as const,
            issues: result.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
          400,
        );
      }
    },
  });
}
