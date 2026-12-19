// Casos de uso da agenda: buscam os dados, chamam as regras puras (packages/shared) e gravam.
// Não sabem nada de HTTP: devolvem resultados ({ ok: true, ... } ou { ok: false, error }) e
// as rotas decidem o status HTTP.
import {
  SLOT_TAKEN,
  checkSlot,
  getAvailability,
  getMenuActions,
  type Appointment,
  type AvailabilityDay,
  type Service,
  type SlotRefusalCode,
} from "@analu/shared";
import { DateTime } from "luxon";
import type { Clock } from "../clock";
import type { Db } from "../db/client";
import { PG_EXCLUSION_VIOLATION, postgresErrorCode } from "../db/errors";
import {
  cancelAppointmentById,
  findActiveAppointmentsBetween,
  findAppointmentById,
  findProfessionalWithClinic,
  findService,
  insertAppointment,
  insertAuditEntry,
  listAppointmentsStartingBetween,
  lockProfessional,
} from "../db/queries";

export interface AgendaDependencies {
  db: Db;
  clock: Clock;
}

export interface NotFound {
  ok: false;
  error: "NOT_FOUND";
  message: string;
}

function notFound(message: string): NotFound {
  return { ok: false, error: "NOT_FOUND", message };
}

// ---- Disponibilidade ----

export async function getProfessionalAvailability(
  { db, clock }: AgendaDependencies,
  input: { professionalId: string; serviceId?: string; from: string; to: string },
): Promise<{ ok: true; timezone: string; days: AvailabilityDay[] } | NotFound> {
  const context = await findProfessionalWithClinic(db, input.professionalId);
  if (!context) return notFound("profissional não encontrado");

  let service: Service | undefined;
  if (input.serviceId !== undefined) {
    service = (await findService(db, input.serviceId)) ?? undefined;
    if (!service) return notFound("serviço não encontrado");
  }

  // Só as consultas que caem no período (da meia-noite de `from` à meia-noite depois de `to`,
  // no fuso da clínica) importam para a disponibilidade.
  const zone = context.clinic.timezone;
  const periodStart = DateTime.fromISO(input.from, { zone }).startOf("day");
  const periodEnd = DateTime.fromISO(input.to, { zone }).plus({ days: 1 }).startOf("day");
  const appointments = await findActiveAppointmentsBetween(
    db,
    input.professionalId,
    periodStart.toJSDate(),
    periodEnd.toJSDate(),
  );

  const days = getAvailability({
    clinic: context.clinic,
    professional: context.professional,
    appointments,
    service,
    from: input.from,
    to: input.to,
    now: clock.now(),
  });

  return { ok: true, timezone: zone, days };
}

// ---- Marcação ----

export interface SlotRefused {
  ok: false;
  error: "SLOT_REFUSED";
  code: SlotRefusalCode;
  reason: string;
}

/** Encaixe: quem marcou e por quê. Vai para a consulta e para o audit_log. */
export interface Override {
  reason: string;
  createdBy: string;
}

export async function bookAppointment(
  { db, clock }: AgendaDependencies,
  input: {
    professionalId: string;
    serviceId: string;
    patientName: string;
    startsAt: string;
    override?: Override;
  },
): Promise<{ ok: true; appointment: Appointment } | NotFound | SlotRefused> {
  const context = await findProfessionalWithClinic(db, input.professionalId);
  if (!context) return notFound("profissional não encontrado");

  const service = await findService(db, input.serviceId);
  if (!service) return notFound("serviço não encontrado");

  const startsAt = DateTime.fromISO(input.startsAt);
  const endsAt = startsAt.plus({ minutes: service.durationMinutes });

  // Mensagem amigável: a regra pura diz se o horário está livre e, se não, por quê.
  // Não é a garantia contra marcação dupla: veja o catch do insert, logo abaixo.
  const check = checkSlot({
    clinic: context.clinic,
    professional: context.professional,
    appointments: await findActiveAppointmentsBetween(
      db,
      input.professionalId,
      startsAt.toJSDate(),
      endsAt.toJSDate(),
    ),
    startsAt: input.startsAt,
    durationMinutes: service.durationMinutes,
    now: clock.now(),
    isOverride: input.override !== undefined,
  });
  if (!check.ok) {
    return { ok: false, error: "SLOT_REFUSED", code: check.code, reason: check.reason };
  }

  try {
    // Consulta e registro de auditoria entram juntos ou nenhum entra: não pode existir
    // encaixe sem o registro de quem fez e por quê.
    const appointment = await db.transaction(async (tx) => {
      // Sem esta trava, pedidos simultâneos para o mesmo horário esperavam uns pelos outros
      // dentro da checagem da constraint, e o Postgres abortava alguns com deadlock (40P01),
      // que virava erro 500. Com ela, cada pedido espera a vez; quem chega depois de uma
      // marcação gravada recebe da constraint o 23P01 de sempre. Medição em docs/decisoes.md.
      await lockProfessional(tx, input.professionalId);
      const created = await insertAppointment(tx, {
        professionalId: input.professionalId,
        serviceId: input.serviceId,
        patientName: input.patientName,
        startsAt: startsAt.toJSDate(),
        endsAt: endsAt.toJSDate(),
        isOverride: input.override !== undefined,
        overrideReason: input.override?.reason,
        createdBy: input.override?.createdBy,
      });
      if (input.override) {
        await insertAuditEntry(tx, {
          occurredAt: DateTime.fromISO(clock.now()).toJSDate(),
          actor: input.override.createdBy,
          action: "appointment.override",
          entityId: created.id,
          // Sem o nome do paciente: o audit_log nunca muda, então um dado pessoal gravado aqui
          // não poderia ser apagado depois. O entityId já liga o registro à consulta.
          details: {
            reason: input.override.reason,
            professionalId: created.professionalId,
            startsAt: created.startsAt,
            endsAt: created.endsAt,
          },
        });
      }
      return created;
    });
    return { ok: true, appointment };
  } catch (error) {
    // Outra marcação para o mesmo horário passou pela checagem acima ao mesmo tempo que esta
    // (as duas leram "livre" antes de qualquer uma gravar). A constraint de exclusão do banco
    // deixou só a primeira entrar; esta recebe o mesmo "horário já ocupado" da checagem.
    if (postgresErrorCode(error) === PG_EXCLUSION_VIOLATION) {
      return { ok: false, error: "SLOT_REFUSED", ...SLOT_TAKEN };
    }
    throw error;
  }
}

// ---- Cancelamento e listagem ----

export interface CannotCancel {
  ok: false;
  error: "CANNOT_CANCEL";
  reason: string;
}

export async function cancelAppointment(
  { db, clock }: AgendaDependencies,
  appointmentId: string,
): Promise<{ ok: true; appointment: Appointment } | NotFound | CannotCancel> {
  const appointment = await findAppointmentById(db, appointmentId);
  if (!appointment) return notFound("consulta não encontrada");

  // Já cancelada: o resultado pedido já vale, então responde sucesso sem mudar nada.
  if (appointment.status === "cancelled") return { ok: true, appointment };

  // Mesma regra do menu ⋯ (packages/shared): não se cancela consulta já realizada.
  const cancel = getMenuActions(appointment, clock.now()).find((action) => action.id === "cancel");
  if (cancel && cancel.disabled) {
    return { ok: false, error: "CANNOT_CANCEL", reason: cancel.reasonIfDisabled };
  }

  const cancelled = await cancelAppointmentById(db, appointmentId);
  return cancelled ? { ok: true, appointment: cancelled } : notFound("consulta não encontrada");
}

export async function listAppointments(
  { db }: AgendaDependencies,
  filter: { professionalId?: string; from: string; to: string },
): Promise<Appointment[]> {
  return listAppointmentsStartingBetween(db, {
    professionalId: filter.professionalId,
    from: DateTime.fromISO(filter.from).toJSDate(),
    to: DateTime.fromISO(filter.to).toJSDate(),
  });
}
