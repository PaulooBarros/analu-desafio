// A API com a clínica em America/Manaus (UTC-4): o "dia" e o expediente vêm do fuso da clínica,
// nunca do fuso do servidor. No CI, este arquivo roda com o processo em TZ=UTC e TZ=Asia/Tokyo.
import type { Appointment, AvailabilityDay } from "@analu/shared";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { clinics } from "../../src/db/schema";
import { createTestApi, type ErrorBody } from "../helpers/api";
import { insertFixtures } from "../helpers/fixtures";
import { prepareTestDatabase, testDb, truncateAll } from "../helpers/test-db";

interface AvailabilityBody {
  timezone: string;
  days: AvailabilityDay[];
}

const api = createTestApi();

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await truncateAll();
  await insertFixtures();
  // Mesmos dados dos outros testes, com a clínica mudada para Manaus.
  await testDb
    .update(clinics)
    .set({ timezone: "America/Manaus" })
    .where(eq(clinics.id, "clinica-teste"));
});

/** Helena trabalha 08–12 e 14–18 no horário local da clínica. */
function booking(startsAt: string) {
  return {
    professionalId: "prof-helena",
    serviceId: "consulta",
    patientName: "Paciente Fictício",
    startsAt,
  };
}

describe("clínica em America/Manaus", () => {
  test("a disponibilidade sai no fuso de Manaus: 08:00 local = 12:00 UTC", async () => {
    const { status, body } = await api.get<AvailabilityBody>(
      "/professionals/prof-helena/availability?from=2027-02-03&to=2027-02-03",
    );

    expect(status).toBe(200);
    expect(body.timezone).toBe("America/Manaus");
    expect(body.days[0]!.slots[0]).toEqual({
      start: "2027-02-03T08:00:00-04:00",
      end: "2027-02-03T08:30:00-04:00",
    });
  });

  test("11:30 UTC é 07:30 em Manaus: fora do expediente (em São Paulo seria 08:30)", async () => {
    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking("2027-02-03T11:30:00Z"),
    );

    expect(status).toBe(422);
    expect(body.reason).toBe("fora do horário de atendimento");
  });

  test("21:30 UTC é 17:30 em Manaus: dentro do expediente (em São Paulo seria 18:30)", async () => {
    const { status, body } = await api.post<Appointment>(
      "/appointments",
      booking("2027-02-03T21:30:00Z"),
    );

    expect(status).toBe(201);
    // O banco guarda o instante em UTC; a conversão para o fuso da clínica é só na borda.
    expect(body.startsAt).toBe("2027-02-03T21:30:00.000Z");
  });
});
