// Tipos do domínio, compartilhados entre a API e o web.
//
// Convenções de formato (todas strings, para serializar em JSON sem conversão):
// - data local: "YYYY-MM-DD" (sempre no fuso da clínica)
// - hora local: "HH:mm"      (sempre no fuso da clínica)
// - instante:   ISO 8601 com offset ou "Z" (ex.: "2027-02-03T13:00:00Z")

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** Trecho de horário local, semiaberto: [start, end). */
export interface Interval {
  start: string;
  end: string;
}

/**
 * Bloqueio de agenda entre as datas `from` e `to` (inclusive).
 * Sem `start`/`end`: bloqueia o dia inteiro. Com os dois: bloqueia só esse trecho em cada dia.
 */
export interface Block {
  from: string;
  to: string;
  start?: string;
  end?: string;
  reason: string;
}

export interface Clinic {
  id: string;
  name: string;
  /** Zona IANA, ex.: "America/Sao_Paulo". Todo "dia" e "hora local" é calculado nela. */
  timezone: string;
  minAdvanceMinutes: number;
  horizonDays: number;
  blocks: Block[];
}

export interface Professional {
  id: string;
  clinicId: string;
  name: string;
  defaultDurationMinutes: number;
  /** Intervalos de trabalho por dia da semana. Dia sem atendimento = lista vazia. */
  workingHours: Record<Weekday, Interval[]>;
  blocks: Block[];
}

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
}

export type AppointmentStatus = "pending" | "confirmed" | "done" | "cancelled" | "no_show";

export interface Appointment {
  id: string;
  professionalId: string;
  serviceId: string;
  patientName: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  isOverride: boolean;
  overrideReason?: string;
  createdBy?: string;
}
