// Rotas de consultas: só validam, chamam os casos de uso e traduzem os resultados para HTTP.
import { createRoute, z } from "@hono/zod-openapi";
import {
  bookAppointment,
  cancelAppointment,
  listAppointments,
  type AgendaDependencies,
} from "../domain/agenda";
import { createRouter } from "./router";
import {
  AppointmentParamsSchema,
  AppointmentSchema,
  BookAppointmentSchema,
  ErrorSchema,
  ListAppointmentsQuerySchema,
  ValidationErrorSchema,
} from "./schemas";

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

const bookRoute = createRoute({
  method: "post",
  path: "/appointments",
  tags: ["Consultas"],
  summary: "Marca uma consulta (fica pendente de confirmação)",
  description:
    "Com `override`, é um encaixe: ignora antecedência, horizonte, expediente e bloqueios, " +
    "grava quem fez e por quê na consulta e no audit_log. A sobreposição continua proibida (409).",
  request: {
    body: { content: { "application/json": { schema: BookAppointmentSchema } }, required: true },
  },
  responses: {
    201: json(AppointmentSchema, "Consulta criada"),
    400: json(ValidationErrorSchema, "Payload inválido"),
    404: json(ErrorSchema, "Profissional ou serviço não encontrado"),
    409: json(ErrorSchema, 'Horário já ocupado ({ error: "SLOT_TAKEN", reason })'),
    422: json(ErrorSchema, 'Horário indisponível ({ error: "SLOT_UNAVAILABLE", reason })'),
  },
});

const cancelRoute = createRoute({
  method: "delete",
  path: "/appointments/{id}",
  tags: ["Consultas"],
  summary: "Cancela a consulta (não apaga; cancelar de novo não muda nada)",
  request: { params: AppointmentParamsSchema },
  responses: {
    200: json(AppointmentSchema, "Consulta cancelada"),
    400: json(ValidationErrorSchema, "Id inválido"),
    404: json(ErrorSchema, "Consulta não encontrada"),
    409: json(ErrorSchema, 'Consulta já realizada ({ error: "CANNOT_CANCEL", reason })'),
  },
});

const listRoute = createRoute({
  method: "get",
  path: "/appointments",
  tags: ["Consultas"],
  summary: "Lista as consultas que começam em [from, to), de todos os status",
  request: { query: ListAppointmentsQuerySchema },
  responses: {
    200: json(z.object({ appointments: z.array(AppointmentSchema) }), "Consultas do período"),
    400: json(ValidationErrorSchema, "Query inválida"),
  },
});

export function appointmentRoutes(deps: AgendaDependencies) {
  const router = createRouter();

  router.openapi(bookRoute, async (c) => {
    const result = await bookAppointment(deps, c.req.valid("json"));

    if (result.ok) {
      return c.json(result.appointment, 201);
    }
    if (result.error === "NOT_FOUND") {
      return c.json({ error: result.error, message: result.message }, 404);
    }
    // Horário ocupado é conflito com outra consulta (409); os outros motivos são regras da
    // agenda que tornam o horário indisponível (422).
    if (result.code === "SLOT_TAKEN") {
      return c.json({ error: "SLOT_TAKEN", reason: result.reason }, 409);
    }
    return c.json({ error: "SLOT_UNAVAILABLE", reason: result.reason }, 422);
  });

  router.openapi(cancelRoute, async (c) => {
    const result = await cancelAppointment(deps, c.req.valid("param").id);

    if (result.ok) {
      return c.json(result.appointment, 200);
    }
    if (result.error === "NOT_FOUND") {
      return c.json({ error: result.error, message: result.message }, 404);
    }
    return c.json({ error: result.error, reason: result.reason }, 409);
  });

  router.openapi(listRoute, async (c) => {
    const appointments = await listAppointments(deps, c.req.valid("query"));
    return c.json({ appointments }, 200);
  });

  return router;
}
