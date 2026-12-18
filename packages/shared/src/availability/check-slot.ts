import type { DateTime } from "luxon";
import type { Appointment, Block, Clinic, Professional } from "../types";
import { atLocalTime, localDate, overlaps, parseInstant, weekdayOf } from "./time";

export type SlotCheck = { ok: true } | { ok: false; reason: string };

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
}

/**
 * Diz se um horário está livre. As regras são checadas nesta ordem e a primeira que falha
 * vira o motivo da recusa:
 *   1. antecedência mínima e horizonte
 *   2. cabe inteiro num intervalo de trabalho
 *   3. não toca bloqueio da clínica nem do profissional
 *   4. não sobrepõe consulta não cancelada
 */
export function checkSlot(input: CheckSlotInput): SlotCheck {
  const zone = input.clinic.timezone;
  const start = parseInstant(input.startsAt, zone);
  const end = start.plus({ minutes: input.durationMinutes });
  const now = parseInstant(input.now, zone);

  // Cada checagem devolve o motivo da recusa, ou null se passou.
  // O ?? só chama a próxima quando a anterior deu null: é isso que garante a ordem.
  const reason =
    checkAdvanceAndHorizon(input.clinic, start, now) ??
    checkWorkingHours(input.professional, start, end, zone) ??
    checkBlocks([...input.clinic.blocks, ...input.professional.blocks], start, end, zone) ??
    checkConflicts(input.professional.id, input.appointments, start, end, zone);

  return reason === null ? { ok: true } : { ok: false, reason };
}

// Regra 1
function checkAdvanceAndHorizon(
  clinic: Clinic,
  start: DateTime<true>,
  now: DateTime<true>,
): string | null {
  const earliestStart = now.plus({ minutes: clinic.minAdvanceMinutes });
  if (start.toMillis() < earliestStart.toMillis()) {
    return `antecedência mínima de ${formatMinutes(clinic.minAdvanceMinutes)}`;
  }

  // Horizonte em dias de calendário da clínica: hoje + N dias é o último dia aceito.
  const lastDay = localDate(now.startOf("day").plus({ days: clinic.horizonDays }));
  // Datas "YYYY-MM-DD" podem ser comparadas como texto: a ordem alfabética é a cronológica.
  if (localDate(start) > lastDay) {
    return `fora do horizonte de ${clinic.horizonDays} dias`;
  }

  return null;
}

// Regra 2
function checkWorkingHours(
  professional: Professional,
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): string | null {
  const date = localDate(start);
  const intervals = professional.workingHours[weekdayOf(start)];

  const fitsInSomeInterval = intervals.some((interval) => {
    const intervalStart = atLocalTime(date, interval.start, zone);
    const intervalEnd = atLocalTime(date, interval.end, zone);
    return start.toMillis() >= intervalStart.toMillis() && end.toMillis() <= intervalEnd.toMillis();
  });

  return fitsInSomeInterval ? null : "fora do horário de atendimento";
}

// Regra 3
function checkBlocks(
  blocks: Block[],
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): string | null {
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

  return hit ? `data indisponível: ${hit.reason}` : null;
}

// Regra 4
function checkConflicts(
  professionalId: string,
  appointments: Appointment[],
  start: DateTime<true>,
  end: DateTime<true>,
  zone: string,
): string | null {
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

  return isTaken ? "horário já ocupado" : null;
}

/** 120 → "2h"; 30 → "30 min"; 90 → "90 min". */
function formatMinutes(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes} min`;
}
