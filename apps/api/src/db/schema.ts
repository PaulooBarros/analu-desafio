// Schema do banco (Drizzle). Daqui o drizzle-kit gera as migrations SQL.
//
// Convenções:
// - Instantes em timestamptz (o Postgres guarda em UTC). Conversão para o fuso da clínica só na borda.
// - Datas e horas locais da clínica em `date` e `time` (sem fuso: o fuso é o da clínica).
// - Cadastros (clínica, profissional, serviço) têm id texto legível, definido por quem cadastra
//   ("prof-helena"). Consultas e auditoria têm uuid gerado pelo banco.
//
// A constraint de exclusão (anti marcação dupla) não pode ser declarada no Drizzle:
// ela está na migration escrita à mão em drizzle/0001_anti_marcacao_dupla.sql.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const weekdayEnum = pgEnum("weekday", ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

export const appointmentStatusEnum = pgEnum("appointment_status", [
  "pending",
  "confirmed",
  "done",
  "cancelled",
  "no_show",
]);

export const clinics = pgTable("clinics", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Zona IANA, ex.: "America/Sao_Paulo". */
  timezone: text("timezone").notNull(),
  minAdvanceMinutes: integer("min_advance_minutes").notNull(),
  horizonDays: integer("horizon_days").notNull(),
});

export const professionals = pgTable("professionals", {
  id: text("id").primaryKey(),
  clinicId: text("clinic_id")
    .notNull()
    .references(() => clinics.id),
  name: text("name").notNull(),
  defaultDurationMinutes: integer("default_duration_minutes").notNull(),
});

/** Uma linha por intervalo: segunda com almoço = duas linhas (08–12 e 14–18). */
export const workingHours = pgTable(
  "working_hours",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    professionalId: text("professional_id")
      .notNull()
      .references(() => professionals.id),
    weekday: weekdayEnum("weekday").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    check("working_hours_start_before_end", sql`${table.startTime} < ${table.endTime}`),
    index("working_hours_professional_idx").on(table.professionalId),
  ],
);

/**
 * Bloqueio da clínica OU de um profissional (exatamente um dos dois).
 * Sem horário = dia inteiro; com horário = só aquele trecho, em cada dia de from_date a to_date.
 */
export const blocks = pgTable(
  "blocks",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    clinicId: text("clinic_id").references(() => clinics.id),
    professionalId: text("professional_id").references(() => professionals.id),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    startTime: time("start_time"),
    endTime: time("end_time"),
    reason: text("reason").notNull(),
  },
  (table) => [
    check(
      "blocks_exactly_one_owner",
      sql`num_nonnulls(${table.clinicId}, ${table.professionalId}) = 1`,
    ),
    check("blocks_dates_in_order", sql`${table.fromDate} <= ${table.toDate}`),
    // Os dois horários juntos, ou nenhum: impede um bloqueio com início e sem fim.
    check(
      "blocks_time_both_or_none",
      sql`(${table.startTime} IS NULL) = (${table.endTime} IS NULL)`,
    ),
    check(
      "blocks_start_before_end",
      sql`${table.startTime} IS NULL OR ${table.startTime} < ${table.endTime}`,
    ),
  ],
);

export const services = pgTable(
  "services",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
  },
  (table) => [check("services_positive_duration", sql`${table.durationMinutes} > 0`)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    professionalId: text("professional_id")
      .notNull()
      .references(() => professionals.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    patientName: text("patient_name").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
    status: appointmentStatusEnum("status").notNull().default("pending"),
    isOverride: boolean("is_override").notNull().default(false),
    overrideReason: text("override_reason"),
    createdBy: text("created_by"),
  },
  (table) => [
    check("appointments_starts_before_ends", sql`${table.startsAt} < ${table.endsAt}`),
    index("appointments_professional_starts_idx").on(table.professionalId, table.startsAt),
  ],
);

/** Registro de ações sensíveis (ex.: encaixe). Só se insere; nunca se altera. */
export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Vem do Clock injetado, não do now() do banco: assim os testes controlam o "quando". */
  occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" }).notNull(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entityId: text("entity_id").notNull(),
  details: jsonb("details").notNull(),
});
