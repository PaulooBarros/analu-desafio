// Dados fictícios da agenda (nada de dado real: é saúde / LGPD).
//
// generateFakeData é uma função pura: com a mesma seed e o mesmo "agora", gera sempre as mesmas
// consultas. As datas são relativas ao "agora" (semana anterior, atual e seguinte), para a
// agenda ter consultas passadas e futuras em qualquer dia em que for aberta.
import type { Appointment, AppointmentStatus, Professional, Service } from "@analu/shared";
import { DateTime } from "luxon";
import { createRandom, pick } from "./random";

export const CLINIC_TIMEZONE = "America/Sao_Paulo";

export type ProfessionalSummary = Pick<Professional, "id" | "name">;

export const PROFESSIONALS: ProfessionalSummary[] = [
  { id: "prof-helena", name: "Dra. Helena Fictícia" },
  { id: "prof-rafael", name: "Dr. Rafael Fictício" },
];

export const SERVICES: Service[] = [
  { id: "consulta", name: "Consulta", durationMinutes: 30 },
  { id: "retorno", name: "Retorno", durationMinutes: 15 },
  { id: "procedimento", name: "Procedimento", durationMinutes: 60 },
];

const FIRST_NAMES = [
  "Ana",
  "Bruno",
  "Carla",
  "Diego",
  "Elisa",
  "Fábio",
  "Gabriela",
  "Henrique",
  "Isabela",
  "João",
  "Larissa",
  "Marcos",
  "Natália",
  "Otávio",
  "Paula",
  "Rafaela",
  "Sérgio",
  "Tatiane",
  "Vinícius",
];
const LAST_NAMES = [
  "Souza",
  "Lima",
  "Dias",
  "Rocha",
  "Martins",
  "Nunes",
  "Alves",
  "Costa",
  "Ribeiro",
  "Moura",
  "Teixeira",
  "Barros",
  "Freitas",
  "Pires",
  "Cardoso",
];

/**
 * Grade de horas de início. Uma consulta por hora, no máximo, e nenhum serviço dura mais de
 * 60 min: assim duas consultas do mesmo profissional nunca se sobrepõem.
 */
const START_HOURS = [8, 9, 10, 11, 14, 15, 16, 17];

/** Chance de cada horário da grade ter consulta. */
const OCCUPANCY = 0.3;

// Status sorteados conforme o horário. Repetir um item aumenta a chance dele sair.
// Realizada e falta só no passado; no passado também sobram pendentes e confirmadas
// (a recepção ainda não registrou o que aconteceu), que é quando o menu oferece "Realizada".
const PAST_STATUSES: AppointmentStatus[] = [
  "done",
  "done",
  "done",
  "no_show",
  "cancelled",
  "confirmed",
  "pending",
];
const FUTURE_STATUSES: AppointmentStatus[] = [
  "pending",
  "pending",
  "confirmed",
  "confirmed",
  "cancelled",
];

export function generateFakeData({ seed, now }: { seed: number; now: string }): {
  professionals: ProfessionalSummary[];
  appointments: Appointment[];
} {
  const nowInClinic = DateTime.fromISO(now, { zone: CLINIC_TIMEZONE });
  if (!nowInClinic.isValid) {
    throw new Error(`instante inválido: ${now}`);
  }
  const random = createRandom(seed);
  const nowMillis = nowInClinic.toMillis();
  // Segunda-feira da semana atual, no fuso da clínica (no Luxon a semana começa na segunda).
  const thisMonday = nowInClinic.startOf("week");

  const appointments: Appointment[] = [];

  for (const weekOffset of [-1, 0, 1]) {
    for (let weekday = 0; weekday < 5; weekday++) {
      const day = thisMonday.plus({ weeks: weekOffset, days: weekday });

      for (const professional of PROFESSIONALS) {
        for (const hour of START_HOURS) {
          if (random() >= OCCUPANCY) continue;

          const service = pick(random, SERVICES);
          // Serviços curtos podem começar na meia hora; o de 60 min começa na hora cheia.
          const minute = service.durationMinutes <= 30 ? pick(random, [0, 30]) : 0;
          const startsAt = day.set({ hour, minute });
          const isPast = startsAt.toMillis() <= nowMillis;

          appointments.push({
            id: `appt-${String(appointments.length + 1).padStart(3, "0")}`,
            professionalId: professional.id,
            serviceId: service.id,
            patientName: `${pick(random, FIRST_NAMES)} ${pick(random, LAST_NAMES)}`,
            startsAt: startsAt.toUTC().toISO(),
            endsAt: startsAt.plus({ minutes: service.durationMinutes }).toUTC().toISO(),
            status: pick(random, isPast ? PAST_STATUSES : FUTURE_STATUSES),
            isOverride: false,
          });
        }
      }
    }
  }

  return { professionals: PROFESSIONALS, appointments };
}
