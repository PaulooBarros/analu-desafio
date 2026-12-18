// Dados fictícios usados só pelos testes do motor de disponibilidade.
//
// Calendário de referência (fevereiro de 2027):
//   seg 01 · ter 02 · qua 03 · qui 04 · sex 05 · sáb 06 · dom 07
//   seg 15, ter 16, qua 17 = Carnaval (bloqueio da clínica)
//   seg 22 a sex 26        = férias da profissional
import type { Appointment, Clinic, Interval, Professional, Service } from "../types";

/** "Agora" fixo dos testes: segunda-feira, 01/02/2027, 07:00 em São Paulo (UTC-3). */
export const NOW = "2027-02-01T07:00:00-03:00";

export const clinic: Clinic = {
  id: "clinic-1",
  name: "Clínica Fictícia Bem-Estar",
  timezone: "America/Sao_Paulo",
  minAdvanceMinutes: 120,
  horizonDays: 60,
  blocks: [{ from: "2027-02-15", to: "2027-02-17", reason: "Carnaval" }],
};

const weekdayHours: Interval[] = [
  { start: "08:00", end: "12:00" },
  { start: "14:00", end: "18:00" },
];

export const professional: Professional = {
  id: "prof-1",
  clinicId: "clinic-1",
  name: "Dra. Helena Fictícia",
  defaultDurationMinutes: 30,
  workingHours: {
    mon: weekdayHours,
    tue: weekdayHours,
    wed: weekdayHours,
    thu: weekdayHours,
    fri: weekdayHours,
    sat: [{ start: "08:00", end: "12:00" }],
    sun: [],
  },
  blocks: [
    { from: "2027-02-22", to: "2027-02-26", reason: "Férias" },
    { from: "2027-02-04", to: "2027-02-04", start: "14:00", end: "16:00", reason: "Reunião" },
  ],
};

export const services = {
  consulta: { id: "consulta", name: "Consulta", durationMinutes: 30 },
  retorno: { id: "retorno", name: "Retorno", durationMinutes: 15 },
  procedimento: { id: "procedimento", name: "Procedimento", durationMinutes: 60 },
} satisfies Record<string, Service>;

/** Monta uma consulta com valores padrão; o teste informa só o que importa para ele. */
export function makeAppointment(
  fields: Pick<Appointment, "startsAt" | "endsAt"> & Partial<Appointment>,
): Appointment {
  return {
    id: "appt-1",
    professionalId: "prof-1",
    serviceId: "consulta",
    patientName: "Paciente Fictício",
    status: "confirmed",
    isOverride: false,
    ...fields,
  };
}
