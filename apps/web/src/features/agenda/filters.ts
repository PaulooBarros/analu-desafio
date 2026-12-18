// Filtros e agrupamento da agenda. Funções puras: recebem a lista e devolvem uma nova,
// sem alterar a original.
import type { Appointment, AppointmentStatus } from "@analu/shared";
import { DateTime } from "luxon";
import { localDateOf } from "./week";

/** "all" = a opção "Todos" dos selects. */
export type StatusFilter = AppointmentStatus | "all";

export interface AgendaFilters {
  professionalId: string; // id do profissional ou "all"
  status: StatusFilter;
}

export function filterAppointments(
  appointments: Appointment[],
  filters: AgendaFilters,
): Appointment[] {
  return appointments.filter(
    (a) =>
      (filters.professionalId === "all" || a.professionalId === filters.professionalId) &&
      (filters.status === "all" || a.status === filters.status),
  );
}

/** Quantas consultas começam em cada um dos dias (no fuso da clínica). Dia sem consulta = 0. */
export function countByDay(
  appointments: Appointment[],
  days: string[],
  zone: string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const day of days) counts[day] = 0;

  for (const appointment of appointments) {
    const day = localDateOf(appointment.startsAt, zone);
    // undefined = dia fora da lista pedida (ex.: outra semana): não conta.
    if (counts[day] !== undefined) counts[day] += 1;
  }
  return counts;
}

/** Consultas que começam no dia (no fuso da clínica), da mais cedo para a mais tarde. */
export function appointmentsOnDay(
  appointments: Appointment[],
  date: string,
  zone: string,
): Appointment[] {
  return appointments
    .filter((a) => localDateOf(a.startsAt, zone) === date)
    .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt));
}

/**
 * Texto comparável: sem acento, minúsculo e sem espaço nas pontas.
 * NFD separa a letra do acento ("ã" vira "a" + "~"); o replace apaga os acentos soltos.
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Consultas cujo nome do paciente contém o texto buscado (ignorando acento e caixa). */
export function searchByPatient(appointments: Appointment[], query: string): Appointment[] {
  const normalizedQuery = normalizeText(query);
  if (normalizedQuery === "") return appointments;
  return appointments.filter((a) => normalizeText(a.patientName).includes(normalizedQuery));
}

function toMillis(instant: string): number {
  return DateTime.fromISO(instant).toMillis();
}
