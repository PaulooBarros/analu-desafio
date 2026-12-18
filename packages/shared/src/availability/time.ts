// Funções de data/hora do motor. Toda conta passa pelo Luxon com a zona da clínica explícita:
// o resultado nunca depende do fuso do servidor ou do navegador.
import { DateTime } from "luxon";
import type { Weekday } from "../types";

/**
 * Converte um instante ISO para a zona da clínica.
 * Uma string sem offset (ex.: "2027-02-03T09:00") é lida como horário local da clínica.
 */
export function parseInstant(iso: string, zone: string): DateTime<true> {
  const instant = DateTime.fromISO(iso, { zone });
  if (!instant.isValid) {
    throw new Error(`instante inválido: ${iso}`);
  }
  return instant;
}

/** Monta o instante de uma data + hora locais da clínica ("2027-02-03" + "14:00"). */
export function atLocalTime(date: string, time: string, zone: string): DateTime<true> {
  const instant = DateTime.fromFormat(`${date} ${time}`, "yyyy-MM-dd HH:mm", { zone });
  if (!instant.isValid) {
    throw new Error(`data/hora local inválida: ${date} ${time}`);
  }
  return instant;
}

/** Data local "YYYY-MM-DD" do instante (o instante já deve estar na zona da clínica). */
export function localDate(instant: DateTime<true>): string {
  return instant.toISODate();
}

// O Luxon numera os dias da semana no padrão ISO: 1 = segunda ... 7 = domingo.
const WEEKDAY_BY_NUMBER = {
  1: "mon",
  2: "tue",
  3: "wed",
  4: "thu",
  5: "fri",
  6: "sat",
  7: "sun",
} as const satisfies Record<number, Weekday>;

export function weekdayOf(instant: DateTime<true>): Weekday {
  return WEEKDAY_BY_NUMBER[instant.weekday];
}

/**
 * Dois trechos semiabertos [início, fim) se sobrepõem?
 * Encostar não é sobrepor: [09:30, 10:00) e [10:00, 10:30) não conflitam.
 */
export function overlaps(
  aStart: DateTime,
  aEnd: DateTime,
  bStart: DateTime,
  bEnd: DateTime,
): boolean {
  return aStart.toMillis() < bEnd.toMillis() && bStart.toMillis() < aEnd.toMillis();
}
