// Textos de data e hora da agenda, em português. Funções puras (o fuso chega por parâmetro).
import { DateTime } from "luxon";

const LOCALE = "pt-BR";

/** "1 a 7 de fevereiro de 2027", repetindo mês e ano só quando a semana atravessa um deles. */
export function formatWeekRange(weekStart: string): string {
  const first = calendarDate(weekStart);
  const last = first.plus({ days: 6 });

  const lastText = format(last, "d 'de' MMMM 'de' yyyy");
  if (first.year !== last.year) {
    return `${format(first, "d 'de' MMMM 'de' yyyy")} a ${lastText}`;
  }
  if (first.month !== last.month) {
    return `${format(first, "d 'de' MMMM")} a ${lastText}`;
  }
  return `${format(first, "d")} a ${lastText}`;
}

/** Hora "09:00" do instante no fuso da clínica. */
export function formatTime(instant: string, zone: string): string {
  const parsed = DateTime.fromISO(instant, { zone });
  if (!parsed.isValid) throw new Error(`instante inválido: ${instant}`);
  return parsed.toFormat("HH:mm");
}

/** "segunda-feira, 1 de fevereiro". */
export function formatDayName(date: string): string {
  return format(calendarDate(date), "cccc, d 'de' MMMM");
}

/** "seg", "ter", ... (o Intl devolve "seg.", e o ponto não ajuda na faixa de dias). */
export function formatWeekdayShort(date: string): string {
  return format(calendarDate(date), "ccc").replace(".", "");
}

/** "3", "14": o número do dia na faixa da semana. */
export function formatDayOfMonth(date: string): string {
  return format(calendarDate(date), "d");
}

/** "1 consulta", "3 consultas". */
export function formatAppointmentCount(count: number): string {
  return count === 1 ? "1 consulta" : `${count} consultas`;
}

function format(date: DateTime, pattern: string): string {
  return date.toFormat(pattern, { locale: LOCALE });
}

function calendarDate(date: string): DateTime<true> {
  const parsed = DateTime.fromISO(date, { zone: "UTC" });
  if (!parsed.isValid) throw new Error(`data inválida: ${date}`);
  return parsed;
}
