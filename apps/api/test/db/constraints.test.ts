// Testa as regras que o próprio banco garante (constraints), direto via SQL/Drizzle.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { PG_CHECK_VIOLATION, PG_EXCLUSION_VIOLATION } from "../../src/db/errors";
import { appointments, blocks, clinics, professionals, services } from "../../src/db/schema";
import {
  expectPostgresError,
  prepareTestDatabase,
  testClient,
  testDb,
  truncateAll,
} from "../helpers/test-db";

beforeAll(prepareTestDatabase);
afterAll(() => testClient.end());

beforeEach(async () => {
  await truncateAll();
  await testDb.insert(clinics).values({
    id: "clinica-teste",
    name: "Clínica Teste",
    timezone: "America/Sao_Paulo",
    minAdvanceMinutes: 120,
    horizonDays: 60,
  });
  await testDb.insert(professionals).values([
    { id: "prof-a", clinicId: "clinica-teste", name: "Profissional A", defaultDurationMinutes: 30 },
    { id: "prof-b", clinicId: "clinica-teste", name: "Profissional B", defaultDurationMinutes: 30 },
  ]);
  await testDb.insert(services).values({ id: "consulta", name: "Consulta", durationMinutes: 30 });
});

/** Insere uma consulta de prof-a; o teste informa só horário e o que mais importar. */
function insertAppointment(fields: {
  startsAt: string;
  endsAt: string;
  professionalId?: string;
  status?: "pending" | "confirmed" | "cancelled";
}) {
  return testDb
    .insert(appointments)
    .values({
      professionalId: fields.professionalId ?? "prof-a",
      serviceId: "consulta",
      patientName: "Paciente Fictício",
      startsAt: new Date(fields.startsAt),
      endsAt: new Date(fields.endsAt),
      status: fields.status ?? "confirmed",
    })
    .returning({ id: appointments.id });
}

describe("constraint anti marcação dupla (appointments)", () => {
  const TEN = { startsAt: "2027-02-03T13:00:00Z", endsAt: "2027-02-03T13:30:00Z" };

  test("recusa consulta sobreposta do mesmo profissional com erro 23P01", async () => {
    await insertAppointment(TEN);

    await expectPostgresError(
      insertAppointment({ startsAt: "2027-02-03T13:15:00Z", endsAt: "2027-02-03T13:45:00Z" }),
      PG_EXCLUSION_VIOLATION,
    );
  });

  test("recusa consulta exatamente no mesmo horário", async () => {
    await insertAppointment(TEN);

    await expectPostgresError(insertAppointment(TEN), PG_EXCLUSION_VIOLATION);
  });

  test("aceita consulta que começa quando a outra termina [início, fim)", async () => {
    await insertAppointment(TEN);

    await insertAppointment({ startsAt: "2027-02-03T13:30:00Z", endsAt: "2027-02-03T14:00:00Z" });
    await insertAppointment({ startsAt: "2027-02-03T12:30:00Z", endsAt: "2027-02-03T13:00:00Z" });

    expect(await testDb.$count(appointments)).toBe(3);
  });

  test("consulta cancelada não ocupa o horário", async () => {
    await insertAppointment({ ...TEN, status: "cancelled" });

    await insertAppointment(TEN);

    expect(await testDb.$count(appointments)).toBe(2);
  });

  test("o mesmo horário é aceito para profissionais diferentes", async () => {
    await insertAppointment(TEN);

    await insertAppointment({ ...TEN, professionalId: "prof-b" });

    expect(await testDb.$count(appointments)).toBe(2);
  });

  test("recusa reativar consulta cancelada se o horário já foi ocupado por outra", async () => {
    const [cancelled] = await insertAppointment({ ...TEN, status: "cancelled" });
    await insertAppointment(TEN);

    await expectPostgresError(
      testDb
        .update(appointments)
        .set({ status: "confirmed" })
        .where(eq(appointments.id, cancelled!.id)),
      PG_EXCLUSION_VIOLATION,
    );
  });
});

describe("constraints de bloqueio (blocks)", () => {
  test("recusa bloqueio com horário de início e sem horário de fim", async () => {
    await expectPostgresError(
      testDb.insert(blocks).values({
        clinicId: "clinica-teste",
        fromDate: "2027-02-04",
        toDate: "2027-02-04",
        startTime: "14:00",
        reason: "Reunião",
      }),
      PG_CHECK_VIOLATION,
    );
  });

  test("recusa bloqueio que é da clínica e do profissional ao mesmo tempo", async () => {
    await expectPostgresError(
      testDb.insert(blocks).values({
        clinicId: "clinica-teste",
        professionalId: "prof-a",
        fromDate: "2027-02-04",
        toDate: "2027-02-04",
        reason: "Reunião",
      }),
      PG_CHECK_VIOLATION,
    );
  });
});
