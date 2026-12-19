import type { DateTime } from "luxon";
import type { Appointment, Block, Clinic, Professional } from "../types";
import { atLocalTime, localDate, overlaps, parseInstant, weekdayOf } from "./time";

/**
 * Por que o horário foi recusado. O `code` é para programas (a API escolhe o status HTTP por
 * ele); o `reason` é a frase em português para mostrar a quem está marcando.
 */
export type SlotRefusalCode =
  "MIN_ADVANCE" | "OUTSIDE_HORIZON" | "OUTSIDE_WORKING_HOURS" | "BLOCKED" | "SLOT_TAKEN";

export interface SlotRefusal {
  code: SlotRefusalCode;
  reason: string;
}

export type SlotCheck = { ok: true } | ({ ok: false } & SlotRefusal);

/**
 * Recusa por conflito com outra consulta. Exportada porque a API usa a mesma frase quando quem
 * barra o conflito é a constraint do banco (duas marcações ao mesmo tempo).
 */
export const SLOT_TAKEN: SlotRefusal = { code: "SLOT_TAKEN", reason: "horário já ocupado" };

export interface CheckSlotInput {
  clinic: Clinic;
  professional: Professional;
  /** Consultas já marcadas; as de outros profissionais são ignoradas. */
  appointments: Appointment[];
  /** Início pedido, instante ISO. */
  startsAt: string;
  durationMinutes: number;
  /** "Agora" injetado (instante ISO). A função nunca lê o relógio. */
  now: string;
  /**
   * Encaixe: a clínica marca de propósito fora das regras 1 a 3, com motivo registrado.
   * A regra 4 (sobreposição) continua valendo: duas consultas no mesmo horário não cabem.
   */
  isOverride?: boolean;
}

/**
 * Diz se um horário está livre. As regras são checadas nesta ordem e a primeira que falha
 * vira o motivo da recusa:
 *   1. antecedência mínima e horizonte
 *   2. cabe inteiro num intervalo de trabalho
 *   3. não toca bloqueio da clínica nem do profissional
 *   4. não sobrepõe consulta não cancelada
 * No encaixe (isOverride), só a regra 4 é checada.
 */
export function checkSlot(input: CheckSlotInput): SlotCheck {
  const zone = input.clinic.timezone;
  const start = parseInstant(input.startsAt, zone);
  const end = start.plus({ minutes: input.durationMinutes });
  const now = parseInstant(input.now, zone);

  // Cada checagem devolve a recusa, ou null se passou.
  // O ?? só chama a próxima quando a anterior deu null: é isso que garante a ordem.
  const agendaRefusal = input.isOverride
    ? null // encaixe: as regras da agenda (1 a 3) não se aplicam
    : (checkAdvanceAndHorizon(input.clinic, start, now) ??
      checkWorkingHours(input.professional, start, end, zone) ??
      checkBlocks([...input.clinic.blocks, ...input.professional.blocks], start, end, zone));
  const refusal =
    agendaRefusal ?? checkConflicts(input.professional.id, input.appointments, start, end, zone);

  return refusal === null ? { ok: true } : { ok: false, ...refusal };
}

// Regra 1
function checkAdvanceAndHorizon(
  clinic: Clinic,
  start: DateTime<true>,
  now: DateTime<true>,
): SlotRefusal | null {
  const earliestStart = now.plus({ minutes: clinic.minAdvanceMinutes });
  if (start.toMillis() < earliestStart.toMillis()) {
    return {
      code: "MIN_ADVANCE",
      reason: `antecedência mínima de ${formatMinutes(clinic.minAdvanceMinutes)}`,
    };
  }

  // Horizonte em dias de calendário da clínica: hoje + N dias é o último dia aceito.
  const lastDay = localDate(now.startOf("day").plus({ days: clinic.horizonDays }));
  // Datas "YYYY-MM-DD" podem ser comparadas como texto: a ordem alfabética é a cronológica.
  if (localDate(start) > lastDay) {
    return {
      code: "OUTSIDE_HORIZON",
      reason: `fora do horizonte de ${clinic.horizonDays} dias`,
    };
  }

  return null;
}

// Regra 2
function checkWorkingHours(
  professional: Professional,
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): SlotRefusal | null {
  const date = localDate(start);
  const intervals = professional.workingHours[weekdayOf(start)];

  const fitsInSomeInterval = intervals.some((interval) => {
    const intervalStart = atLocalTime(date, interval.start, zone);
    const intervalEnd = atLocalTime(date, interval.end, zone);
    return start.toMillis() >= intervalStart.toMillis() && end.toMillis() <= intervalEnd.toMillis();
  });

  return fitsInSomeInterval
    ? null
    : { code: "OUTSIDE_WORKING_HOURS", reason: "fora do horário de atendimento" };
}

// Regra 3
function checkBlocks(
  blocks: Block[],
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): SlotRefusal | null {
  // A regra 2 já garantiu que a consulta cabe num intervalo do dia, então ela não vira o dia:
  // basta olhar a data do início.
  const date = localDate(start);

  const hit = blocks.find((block) => {
    const isWithinDates = block.from <= date && date <= block.to;
    if (!isWithinDates) return false;

    // Sem horário: bloqueio de dia inteiro.
    if (block.start === undefined || block.end === undefined) return true;

    return overlaps(
      start,
      end,
      atLocalTime(date, block.start, zone),
      atLocalTime(date, block.end, zone),
    );
  });

  return hit ? { code: "BLOCKED", reason: `data indisponível: ${hit.reason}` } : null;
}

// Regra 4
function checkConflicts(
  professionalId: string,
  appointments: Appointment[],
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): SlotRefusal | null {
  const isTaken = appointments.some(
    (appointment) =>
      appointment.professionalId === professionalId &&
      appointment.status !== "cancelled" &&
      overlaps(
        start,
        end,
        parseInstant(appointment.startsAt, zone),
        parseInstant(appointment.endsAt, zone),
      ),
  );

  return isTaken ? SLOT_TAKEN : null;
}

/** 120 → "2h"; 30 → "30 min"; 90 → "90 min". */
function formatMinutes(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes} min`;
}
