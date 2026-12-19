// Schemas Zod da API. Servem para duas coisas ao mesmo tempo:
// validar a entrada (query, params, body) e gerar o OpenAPI que alimenta a página /docs.
import { z } from "@hono/zod-openapi";
import { DateTime } from "luxon";

/** Maior período aceito na disponibilidade, em dias (inclusive). Protege contra consultas enormes. */
export const MAX_AVAILABILITY_DAYS = 62;

// ---- Erros ----

export const ErrorSchema = z
  .object({
    error: z.string().openapi({ example: "NOT_FOUND" }),
    message: z.string().optional().openapi({ example: "profissional não encontrado" }),
    reason: z.string().optional().openapi({ example: "fora do horário de atendimento" }),
  })
  .openapi("Error");

export const ValidationErrorSchema = z
  .object({
    error: z.literal("VALIDATION_ERROR"),
    issues: z.array(z.object({ path: z.string(), message: z.string() })),
  })
  .openapi("ValidationError");

// ---- Disponibilidade ----

export const ProfessionalParamsSchema = z.object({
  id: z.string().min(1).openapi({ example: "prof-helena" }),
});

export const AvailabilityQuerySchema = z
  .object({
    from: z.iso
      .date()
      .openapi({ example: "2027-02-03", description: "Primeiro dia (fuso da clínica)" }),
    to: z.iso.date().openapi({ example: "2027-02-05", description: "Último dia, inclusive" }),
    serviceId: z
      .string()
      .min(1)
      .optional()
      .openapi({ example: "consulta", description: "Sem serviço, vale a duração padrão" }),
  })
  // Datas "YYYY-MM-DD" comparam certo como texto.
  .refine((query) => query.from <= query.to, {
    path: ["to"],
    message: "to deve ser igual ou depois de from",
  })
  .refine((query) => daysInclusive(query.from, query.to) <= MAX_AVAILABILITY_DAYS, {
    path: ["to"],
    message: `o período pode ter no máximo ${MAX_AVAILABILITY_DAYS} dias`,
  });

/** Quantos dias de calendário há de `from` a `to`, contando os dois. */
function daysInclusive(from: string, to: string): number {
  // Em UTC só para contar dias: aqui não há horário, então o fuso não muda a conta.
  const start = DateTime.fromISO(from, { zone: "UTC" });
  const end = DateTime.fromISO(to, { zone: "UTC" });
  return end.diff(start, "days").days + 1;
}

const SlotSchema = z.object({
  start: z.string().openapi({ example: "2027-02-03T08:00:00-03:00" }),
  end: z.string().openapi({ example: "2027-02-03T08:30:00-03:00" }),
});

export const AvailabilitySchema = z
  .object({
    timezone: z.string().openapi({ example: "America/Sao_Paulo" }),
    days: z.array(
      z.object({
        date: z.string().openapi({ example: "2027-02-03" }),
        slots: z.array(SlotSchema),
      }),
    ),
  })
  .openapi("Availability");

// ---- Consultas ----

export const AppointmentSchema = z
  .object({
    id: z.uuid(),
    professionalId: z.string(),
    serviceId: z.string(),
    patientName: z.string(),
    startsAt: z.string().openapi({ example: "2027-02-03T12:00:00.000Z" }),
    endsAt: z.string().openapi({ example: "2027-02-03T12:30:00.000Z" }),
    status: z.enum(["pending", "confirmed", "done", "cancelled", "no_show"]),
    isOverride: z.boolean(),
    overrideReason: z.string().optional(),
    createdBy: z.string().optional(),
  })
  .openapi("Appointment");

/**
 * Encaixe: marca fora da antecedência, do horizonte, do expediente e dos bloqueios.
 * Não há login nesta API, então quem fez (createdBy) vem no próprio pedido.
 */
const OverrideSchema = z
  .object({
    // trim antes do min: 5 espaços não contam como motivo.
    reason: z
      .string()
      .trim()
      .min(5)
      .max(500)
      .openapi({ example: "Paciente com dor aguda, encaixe autorizado pela Dra. Helena" }),
    createdBy: z.string().trim().min(1).max(100).openapi({ example: "recepcao-ana" }),
  })
  .openapi("Override", {
    description: "Encaixe. A sobreposição com outra consulta continua proibida (409).",
  });

export const BookAppointmentSchema = z
  .object({
    professionalId: z.string().min(1).openapi({ example: "prof-helena" }),
    serviceId: z.string().min(1).openapi({ example: "consulta" }),
    patientName: z.string().trim().min(1).max(200).openapi({ example: "Ana Souza" }),
    // offset: true exige o fuso ("Z" ou "-03:00"): um horário sem fuso seria ambíguo.
    startsAt: z.iso
      .datetime({ offset: true })
      .openapi({ example: "2027-02-03T09:00:00-03:00", description: "Instante ISO com fuso" }),
    override: OverrideSchema.optional(),
  })
  .openapi("BookAppointment");

export const AppointmentParamsSchema = z.object({
  id: z.uuid().openapi({ example: "7c9e6679-7425-40de-944b-e07fc1f90ae7" }),
});

export const ListAppointmentsQuerySchema = z
  .object({
    professionalId: z.string().min(1).optional().openapi({ example: "prof-helena" }),
    from: z.iso
      .datetime({ offset: true })
      .openapi({ example: "2027-02-01T00:00:00-03:00", description: "Início, inclusive" }),
    to: z.iso
      .datetime({ offset: true })
      .openapi({ example: "2027-02-08T00:00:00-03:00", description: "Fim, exclusive" }),
  })
  .refine((query) => DateTime.fromISO(query.from) < DateTime.fromISO(query.to), {
    path: ["to"],
    message: "to deve ser depois de from",
  });
