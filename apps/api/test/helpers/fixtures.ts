// Dados fictícios dos testes da API, inseridos direto no banco de teste.
// Mesmo calendário dos testes do motor (packages/shared):
//   seg 01/02/2027 = "agora" (07:00 em São Paulo) · qua 03/02 = dia livre · dom 07/02 = sem expediente
//   15 a 17/02 = Carnaval (bloqueio da clínica)
import { blocks, clinics, professionals, services, workingHours } from "../../src/db/schema";
import { testDb } from "./test-db";

/** seg 01/02/2027 07:00 em São Paulo. */
export const NOW = "2027-02-01T10:00:00Z";

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri"] as const;

export async function insertFixtures() {
  await testDb.insert(clinics).values({
    id: "clinica-teste",
    name: "Clínica Fictícia",
    timezone: "America/Sao_Paulo",
    minAdvanceMinutes: 120,
    horizonDays: 60,
  });

  await testDb.insert(professionals).values([
    {
      id: "prof-helena",
      clinicId: "clinica-teste",
      name: "Dra. Helena Fictícia",
      defaultDurationMinutes: 30,
    },
    {
      id: "prof-rafael",
      clinicId: "clinica-teste",
      name: "Dr. Rafael Fictício",
      defaultDurationMinutes: 30,
    },
  ]);

  await testDb.insert(workingHours).values([
    // Helena: seg a sex, 08–12 e 14–18 (almoço das 12 às 14)
    ...WEEKDAYS.flatMap((weekday) => [
      { professionalId: "prof-helena", weekday, startTime: "08:00", endTime: "12:00" },
      { professionalId: "prof-helena", weekday, startTime: "14:00", endTime: "18:00" },
    ]),
    // Rafael: seg a sex, 09–17
    ...WEEKDAYS.map((weekday) => ({
      professionalId: "prof-rafael",
      weekday,
      startTime: "09:00",
      endTime: "17:00",
    })),
  ]);

  await testDb.insert(services).values([
    { id: "consulta", name: "Consulta", durationMinutes: 30 },
    { id: "retorno", name: "Retorno", durationMinutes: 15 },
    { id: "procedimento", name: "Procedimento", durationMinutes: 60 },
  ]);

  const carnaval = {
    clinicId: "clinica-teste",
    fromDate: "2027-02-15",
    toDate: "2027-02-17",
    reason: "Carnaval",
  };
  await testDb.insert(blocks).values(carnaval);
}
