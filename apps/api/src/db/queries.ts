// Consultas ao banco e conversão linha do banco → tipo do domínio (packages/shared).
// Nada de regra de negócio aqui: só buscar, gravar e converter formatos.
import type {
  Appointment,
  Block,
  Clinic,
  Interval,
  Professional,
  Service,
  Weekday,
} from "@analu/shared";
import { and, asc, eq, gt, gte, lt, ne, or } from "drizzle-orm";
import type { Db, DbOrTransaction, Transaction } from "./client";
import {
  appointments,
  auditLog,
  blocks,
  clinics,
  professionals,
  services,
  workingHours,
} from "./schema";

/** Profissional com a clínica dele, expedientes e bloqueios — tudo que o motor precisa. */
export async function findProfessionalWithClinic(
  db: Db,
  professionalId: string,
): Promise<{ clinic: Clinic; professional: Professional } | null> {
  const [row] = await db
    .select()
    .from(professionals)
    .innerJoin(clinics, eq(professionals.clinicId, clinics.id))
    .where(eq(professionals.id, professionalId));
  if (!row) return null;

  const hourRows = await db
    .select()
    .from(workingHours)
    .where(eq(workingHours.professionalId, professionalId))
    .orderBy(asc(workingHours.startTime));

  // Bloqueios da clínica e do profissional numa consulta só; separados logo abaixo.
  const blockRows = await db
    .select()
    .from(blocks)
    .where(or(eq(blocks.clinicId, row.clinics.id), eq(blocks.professionalId, professionalId)));

  return {
    clinic: {
      ...row.clinics,
      blocks: blockRows.filter((block) => block.clinicId !== null).map(toBlock),
    },
    professional: {
      ...row.professionals,
      workingHours: toWorkingHours(hourRows),
      blocks: blockRows.filter((block) => block.professionalId !== null).map(toBlock),
    },
  };
}

export async function findService(db: Db, serviceId: string): Promise<Service | null> {
  const [row] = await db.select().from(services).where(eq(services.id, serviceId));
  return row ?? null;
}

/** Consultas não canceladas do profissional que tocam o trecho [from, to). */
export async function findActiveAppointmentsBetween(
  db: Db,
  professionalId: string,
  from: Date,
  to: Date,
): Promise<Appointment[]> {
  const rows = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.professionalId, professionalId),
        ne(appointments.status, "cancelled"),
        // Sobreposição de intervalos semiabertos: começa antes do fim E termina depois do início.
        lt(appointments.startsAt, to),
        gt(appointments.endsAt, from),
      ),
    );
  return rows.map(toAppointment);
}

/** Consultas (de todos os status) que começam em [from, to), em ordem de início. */
export async function listAppointmentsStartingBetween(
  db: Db,
  filter: { professionalId?: string; from: Date; to: Date },
): Promise<Appointment[]> {
  const rows = await db
    .select()
    .from(appointments)
    .where(
      and(
        filter.professionalId ? eq(appointments.professionalId, filter.professionalId) : undefined,
        gte(appointments.startsAt, filter.from),
        lt(appointments.startsAt, filter.to),
      ),
    )
    .orderBy(asc(appointments.startsAt), asc(appointments.professionalId));
  return rows.map(toAppointment);
}

/**
 * Trava a linha da profissional até o fim da transação (SELECT ... FOR UPDATE). Outra transação
 * que pedir a mesma trava espera esta terminar: marcações da mesma profissional gravam uma de
 * cada vez.
 */
export async function lockProfessional(tx: Transaction, professionalId: string): Promise<void> {
  await tx
    .select({ id: professionals.id })
    .from(professionals)
    .where(eq(professionals.id, professionalId))
    .for("update");
}

export async function insertAppointment(
  db: DbOrTransaction,
  values: {
    professionalId: string;
    serviceId: string;
    patientName: string;
    startsAt: Date;
    endsAt: Date;
    // Só o encaixe preenche estes três; nas outras marcações ficam com o padrão do banco.
    isOverride?: boolean;
    overrideReason?: string;
    createdBy?: string;
  },
): Promise<Appointment> {
  const [row] = await db.insert(appointments).values(values).returning();
  return toAppointment(row!);
}

/** Grava uma linha em audit_log. Essa tabela só recebe insert: o registro nunca muda. */
export async function insertAuditEntry(
  db: DbOrTransaction,
  entry: {
    occurredAt: Date;
    actor: string;
    action: string;
    entityId: string;
    details: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLog).values(entry);
}

export async function findAppointmentById(db: Db, id: string): Promise<Appointment | null> {
  const [row] = await db.select().from(appointments).where(eq(appointments.id, id));
  return row ? toAppointment(row) : null;
}

/**
 * Marca a consulta como cancelada (não apaga). Cancelar de novo não muda nada.
 * Devolve null se a consulta não existe.
 */
export async function cancelAppointmentById(db: Db, id: string): Promise<Appointment | null> {
  const [row] = await db
    .update(appointments)
    .set({ status: "cancelled" })
    .where(eq(appointments.id, id))
    .returning();
  return row ? toAppointment(row) : null;
}

// ---- Conversões linha → domínio ----

/** O Postgres devolve `time` como "08:00:00"; o domínio usa "08:00". */
function toHourMinute(time: string): string {
  return time.slice(0, 5);
}

function toWorkingHours(rows: (typeof workingHours.$inferSelect)[]): Record<Weekday, Interval[]> {
  const result: Record<Weekday, Interval[]> = {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: [],
  };
  for (const row of rows) {
    result[row.weekday].push({
      start: toHourMinute(row.startTime),
      end: toHourMinute(row.endTime),
    });
  }
  return result;
}

function toBlock(row: typeof blocks.$inferSelect): Block {
  const block: Block = { from: row.fromDate, to: row.toDate, reason: row.reason };
  // O banco garante que os dois horários vêm juntos ou nenhum (CHECK blocks_time_both_or_none).
  if (row.startTime !== null && row.endTime !== null) {
    block.start = toHourMinute(row.startTime);
    block.end = toHourMinute(row.endTime);
  }
  return block;
}

function toAppointment(row: typeof appointments.$inferSelect): Appointment {
  return {
    id: row.id,
    professionalId: row.professionalId,
    serviceId: row.serviceId,
    patientName: row.patientName,
    // Instantes saem em ISO UTC ("...Z"), do jeito que o banco guarda.
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    isOverride: row.isOverride,
    overrideReason: row.overrideReason ?? undefined,
    createdBy: row.createdBy ?? undefined,
  };
}
