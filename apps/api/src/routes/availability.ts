// Rota de disponibilidade: só valida, chama o caso de uso e traduz o resultado para HTTP.
import { createRoute } from "@hono/zod-openapi";
import { getProfessionalAvailability, type AgendaDependencies } from "../domain/agenda";
import { createRouter } from "./router";
import {
  AvailabilityQuerySchema,
  AvailabilitySchema,
  ErrorSchema,
  ProfessionalParamsSchema,
  ValidationErrorSchema,
} from "./schemas";

const getAvailabilityRoute = createRoute({
  method: "get",
  path: "/professionals/{id}/availability",
  tags: ["Disponibilidade"],
  summary: "Horários livres do profissional, dia a dia, no fuso da clínica",
  request: { params: ProfessionalParamsSchema, query: AvailabilityQuerySchema },
  responses: {
    200: {
      description: "Dias do período (inclusive os sem horário livre) com os slots livres",
      content: { "application/json": { schema: AvailabilitySchema } },
    },
    400: {
      description: "Query inválida",
      content: { "application/json": { schema: ValidationErrorSchema } },
    },
    404: {
      description: "Profissional ou serviço não encontrado",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

export function availabilityRoutes(deps: AgendaDependencies) {
  const router = createRouter();

  router.openapi(getAvailabilityRoute, async (c) => {
    const { id } = c.req.valid("param");
    const query = c.req.valid("query");

    const result = await getProfessionalAvailability(deps, { professionalId: id, ...query });

    if (!result.ok) {
      return c.json({ error: result.error, message: result.message }, 404);
    }
    return c.json({ timezone: result.timezone, days: result.days }, 200);
  });

  return router;
}
