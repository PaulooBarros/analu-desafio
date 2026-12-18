import { beforeAll, describe, expect, test } from "bun:test";
import { asc, eq } from "drizzle-orm";
import { fixedClock } from "../../src/clock";
import { appointments, blocks, clinics, professionals, services } from "../../src/db/schema";
import { seed } from "../../src/db/seed";
import { prepareTestDatabase, testDb } from "../helpers/test-db";

beforeAll(prepareTestDatabase);

// Quarta-feira, 03/02/2027, 12:00 em São Paulo. "Semana que vem" começa na seg 08/02.
const clock = fixedClock("2027-02-03T15:00:00Z");

describe("seed", () => {
  test("cria a clínica, 2 profissionais, 3 serviços e as consultas fictícias", async () => {
    await seed(testDb, clock);

    expect(await testDb.$count(clinics)).toBe(1);
    expect(await testDb.$count(professionals)).toBe(2);
    expect(await testDb.$count(services)).toBe(3);
    expect(await testDb.$count(appointments)).toBe(8);
    expect(await testDb.$count(appointments, eq(appointments.status, "cancelled"))).toBe(1);
  });

  test("marca as consultas na semana seguinte ao 'agora', no horário da clínica", async () => {
    await seed(testDb, clock);

    const [first] = await testDb
      .select()
      .from(appointments)
      .where(eq(appointments.professionalId, "prof-helena"))
      .orderBy(asc(appointments.startsAt))
      .offset(2); // as 2 primeiras são da semana passada (realizada e falta)

    // seg 08/02/2027 09:00 em São Paulo (UTC-3) = 12:00 UTC
    expect(first?.startsAt.toISOString()).toBe("2027-02-08T12:00:00.000Z");
    expect(first?.status).toBe("confirmed");
  });

  test("tem o bloqueio de Carnaval da clínica (15 a 17/02/2027)", async () => {
    await seed(testDb, clock);

    const [carnaval] = await testDb.select().from(blocks).where(eq(blocks.reason, "Carnaval"));

    expect(carnaval).toMatchObject({
      clinicId: "clinica-bem-estar",
      fromDate: "2027-02-15",
      toDate: "2027-02-17",
      startTime: null,
    });
  });

  test("rodar o seed de novo substitui os dados em vez de duplicar", async () => {
    await seed(testDb, clock);
    await seed(testDb, clock);

    expect(await testDb.$count(appointments)).toBe(8);
  });
});
