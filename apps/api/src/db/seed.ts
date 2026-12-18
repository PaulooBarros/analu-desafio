// Dados fictícios para desenvolvimento (nada de dado real: é saúde / LGPD).
// Uso: bun run db:seed   — APAGA os dados atuais e recria tudo.
//
// As consultas são marcadas em datas relativas ao "agora" (semana passada e semana que vem),
// para o seed continuar útil em qualquer dia que for rodado. O Carnaval é uma data fixa.
import { DateTime } from "luxon";
import { systemClock, type Clock } from "../clock";
import { createDb, type Db } from "./client";
import { databaseUrl } from "./env";
import { assertNotProduction, truncateAllTables } from "./maintenance";
import {
  appointments,
  blocks,
  clinics,
  professionals,
  services,
  workingHours,
  type appointmentStatusEnum,
  type weekdayEnum,
} from "./schema";

const CLINIC_ID = "clinica-bem-estar";
const TIMEZONE = "America/Sao_Paulo";

type Weekday = (typeof weekdayEnum.enumValues)[number];
type AppointmentStatus = (typeof appointmentStatusEnum.enumValues)[number];

const SERVICES = [
  { id: "consulta", name: "Consulta", durationMinutes: 30 },
  { id: "retorno", name: "Retorno", durationMinutes: 15 },
  { id: "procedimento", name: "Procedimento", durationMinutes: 60 },
] as const;

type ServiceId = (typeof SERVICES)[number]["id"];

export async function seed(db: Db, clock: Clock) {
  // Segunda-feira desta semana, no fuso da clínica (no Luxon a semana começa na segunda).
  const thisMonday = DateTime.fromISO(clock.now(), { zone: TIMEZONE }).startOf("week");
  const lastWeek = thisMonday.minus({ weeks: 1 });
  const nextWeek = thisMonday.plus({ weeks: 1 });

  await db.transaction(async (tx) => {
    await truncateAllTables(tx);

    await tx.insert(clinics).values({
      id: CLINIC_ID,
      name: "Clínica Fictícia Bem-Estar",
      timezone: TIMEZONE,
      minAdvanceMinutes: 120,
      horizonDays: 60,
    });

    await tx.insert(professionals).values([
      {
        id: "prof-helena",
        clinicId: CLINIC_ID,
        name: "Dra. Helena Fictícia",
        defaultDurationMinutes: 30,
      },
      {
        id: "prof-rafael",
        clinicId: CLINIC_ID,
        name: "Dr. Rafael Fictício",
        defaultDurationMinutes: 30,
      },
    ]);

    await tx.insert(services).values([...SERVICES]);

    await tx.insert(workingHours).values([
      // Helena: segunda a sexta, com almoço das 12:00 às 14:00
      ...(["mon", "tue", "wed", "thu", "fri"] as const).flatMap((weekday) => [
        hours("prof-helena", weekday, "08:00", "12:00"),
        hours("prof-helena", weekday, "14:00", "18:00"),
      ]),
      // Rafael: segunda a quinta direto; sexta só de manhã
      ...(["mon", "tue", "wed", "thu"] as const).map((weekday) =>
        hours("prof-rafael", weekday, "09:00", "17:00"),
      ),
      hours("prof-rafael", "fri", "09:00", "12:00"),
    ]);

    await tx.insert(blocks).values([
      { clinicId: CLINIC_ID, fromDate: "2027-02-15", toDate: "2027-02-17", reason: "Carnaval" },
      {
        // Férias do Rafael: a semana inteira daqui a duas semanas
        professionalId: "prof-rafael",
        fromDate: localDate(thisMonday.plus({ weeks: 2 })),
        toDate: localDate(thisMonday.plus({ weeks: 2, days: 4 })),
        reason: "Férias",
      },
      {
        // Bloqueio de meio período: quinta que vem, 14:00–16:00
        professionalId: "prof-helena",
        fromDate: localDate(nextWeek.plus({ days: 3 })),
        toDate: localDate(nextWeek.plus({ days: 3 })),
        startTime: "14:00",
        endTime: "16:00",
        reason: "Reunião de equipe",
      },
    ]);

    await tx.insert(appointments).values([
      // Semana passada (já aconteceram)
      appointment("prof-helena", "consulta", lastWeek, "09:00", "Gabriela Alves", "done"),
      appointment(
        "prof-helena",
        "consulta",
        lastWeek.plus({ days: 1 }),
        "10:00",
        "Henrique Costa",
        "no_show",
      ),
      // Semana que vem
      appointment("prof-helena", "consulta", nextWeek, "09:00", "Ana Souza", "confirmed"),
      appointment("prof-helena", "retorno", nextWeek, "09:30", "Bruno Lima", "pending"),
      appointment("prof-helena", "consulta", nextWeek, "10:00", "Carla Dias", "cancelled"),
      appointment(
        "prof-helena",
        "procedimento",
        nextWeek.plus({ days: 1 }),
        "14:00",
        "Diego Rocha",
        "confirmed",
      ),
      appointment("prof-rafael", "consulta", nextWeek, "09:00", "Elisa Martins", "pending"),
      appointment(
        "prof-rafael",
        "consulta",
        nextWeek.plus({ days: 2 }),
        "11:00",
        "Fábio Nunes",
        "confirmed",
      ),
    ]);
  });
}

function hours(professionalId: string, weekday: Weekday, startTime: string, endTime: string) {
  return { professionalId, weekday, startTime, endTime };
}

function localDate(day: DateTime): string {
  return day.toFormat("yyyy-MM-dd");
}

/** Consulta num dia + hora locais da clínica; o fim sai da duração do serviço. */
function appointment(
  professionalId: string,
  serviceId: ServiceId,
  day: DateTime,
  time: string,
  patientName: string,
  status: AppointmentStatus,
) {
  const [hour, minute] = time.split(":").map(Number);
  const startsAt = day.set({ hour, minute });
  const duration = SERVICES.find((service) => service.id === serviceId)!.durationMinutes;
  return {
    professionalId,
    serviceId,
    patientName,
    status,
    startsAt: startsAt.toJSDate(),
    endsAt: startsAt.plus({ minutes: duration }).toJSDate(),
  };
}

if (import.meta.main) {
  assertNotProduction("db:seed");
  const { db, client } = createDb(databaseUrl);
  await seed(db, systemClock);
  await client.end();
  console.log("Seed aplicado: 1 clínica, 2 profissionais, 3 serviços, 8 consultas.");
}
