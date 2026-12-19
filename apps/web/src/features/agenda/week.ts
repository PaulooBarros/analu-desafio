// Semanas e dias da agenda. Funções puras: o "agora" e o fuso chegam por parâmetro.
//
// Dois tipos de valor circulam aqui:
// - instante: ISO com fuso ("2027-02-03T15:00:00Z"), um ponto exato no tempo;
// - data: "YYYY-MM-DD", um dia do calendário da clínica, sem hora.
//
// Conta com data (somar dias, achar a segunda-feira) é feita em UTC de propósito: UTC não tem
// horário de verão, então "dia + 1" é sempre o dia seguinte, sem horas sumindo ou sobrando.
import { DateTime } from "luxon";

/** Dia do calendário (YYYY-MM-DD) em que o instante cai, no fuso da clínica. */
export function localDateOf(instant: string, zone: string): string {
  const parsed = DateTime.fromISO(instant, { zone });
  if (!parsed.isValid) throw new Error(`instante inválido: ${instant}`);
  return parsed.toISODate();
}

/** Segunda-feira (YYYY-MM-DD) da semana em que o instante cai, no fuso da clínica. */
export function weekStartOf(instant: string, zone: string): string {
  return mondayOf(localDateOf(instant, zone));
}

/** Segunda-feira da semana da data. */
export function mondayOf(date: string): string {
  // No Luxon a semana começa na segunda (padrão ISO), como na agenda.
  return calendarDate(date).startOf("week").toISODate();
}

/** Os 7 dias da semana, de segunda a domingo. */
export function daysOfWeek(weekStart: string): string[] {
  const monday = calendarDate(weekStart);
  return Array.from({ length: 7 }, (_, index) => monday.plus({ days: index }).toISODate());
}

/** A mesma data, `weeks` semanas depois (ou antes, se negativo). */
export function addWeeks(date: string, weeks: number): string {
  return calendarDate(date).plus({ weeks }).toISODate();
}

/**
 * O texto é uma data "YYYY-MM-DD" que existe no calendário? Serve para valores que vêm de fora,
 * como a URL: "2027-02-31" ou "ontem" são recusados.
 */
export function isCalendarDate(value: string): boolean {
  return DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "UTC" }).isValid;
}

function calendarDate(date: string): DateTime<true> {
  const parsed = DateTime.fromISO(date, { zone: "UTC" });
  if (!parsed.isValid) throw new Error(`data inválida: ${date}`);
  return parsed;
}
