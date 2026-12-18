import type { Appointment, AvailabilityDay } from "@analu/shared";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createTestApi, type ErrorBody } from "../helpers/api";
import { insertFixtures } from "../helpers/fixtures";
import { prepareTestDatabase, truncateAll } from "../helpers/test-db";

interface AvailabilityBody {
  timezone: string;
  days: AvailabilityDay[];
}

const api = createTestApi();

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await truncateAll();
  await insertFixtures();
});

/** Horários de início (ISO com offset) de um dia da resposta. */
async function startsOn(date: string, query = "") {
  const { body } = await api.get<AvailabilityBody>(
    `/professionals/prof-helena/availability?from=${date}&to=${date}${query}`,
  );
  return body.days[0]!.slots.map((slot) => slot.start);
}

describe("GET /professionals/:id/availability", () => {
  test("devolve o fuso da clínica e os horários livres de cada dia do período", async () => {
    const { status, body } = await api.get<AvailabilityBody>(
      "/professionals/prof-helena/availability?from=2027-02-03&to=2027-02-04",
    );

    expect(status).toBe(200);
    expect(body.timezone).toBe("America/Sao_Paulo");
    expect(body.days.map((day) => day.date)).toEqual(["2027-02-03", "2027-02-04"]);
    expect(body.days[0]!.slots).toHaveLength(16);
    expect(body.days[0]!.slots[0]).toEqual({
      start: "2027-02-03T08:00:00-03:00",
      end: "2027-02-03T08:30:00-03:00",
    });
  });

  test("usa a duração do serviço informado em serviceId (procedimento de 60 min)", async () => {
    const starts = await startsOn("2027-02-03", "&serviceId=procedimento");

    expect(starts).toHaveLength(8);
    expect(starts.slice(0, 2)).toEqual(["2027-02-03T08:00:00-03:00", "2027-02-03T09:00:00-03:00"]);
  });

  test("marcar uma consulta tira o horário da disponibilidade", async () => {
    await api.post("/appointments", {
      professionalId: "prof-helena",
      serviceId: "consulta",
      patientName: "Ana Souza",
      startsAt: "2027-02-03T09:00:00-03:00",
    });

    const starts = await startsOn("2027-02-03");

    expect(starts).not.toContain("2027-02-03T09:00:00-03:00");
    expect(starts).toHaveLength(15);
  });

  test("cancelar a consulta devolve o horário à disponibilidade", async () => {
    const { body: created } = await api.post<Appointment>("/appointments", {
      professionalId: "prof-helena",
      serviceId: "consulta",
      patientName: "Ana Souza",
      startsAt: "2027-02-03T09:00:00-03:00",
    });
    await api.delete(`/appointments/${created.id}`);

    const starts = await startsOn("2027-02-03");

    expect(starts).toContain("2027-02-03T09:00:00-03:00");
    expect(starts).toHaveLength(16);
  });

  test("404 quando o profissional não existe", async () => {
    const { status, body } = await api.get<ErrorBody>(
      "/professionals/prof-inexistente/availability?from=2027-02-03&to=2027-02-03",
    );

    expect(status).toBe(404);
    expect(body).toEqual({ error: "NOT_FOUND", message: "profissional não encontrado" });
  });

  test("404 quando o serviço não existe", async () => {
    const { status, body } = await api.get<ErrorBody>(
      "/professionals/prof-helena/availability?from=2027-02-03&to=2027-02-03&serviceId=massagem",
    );

    expect(status).toBe(404);
    expect(body).toEqual({ error: "NOT_FOUND", message: "serviço não encontrado" });
  });

  test.each([
    { case: "sem from", query: "to=2027-02-03" },
    { case: "data que não existe", query: "from=2027-02-30&to=2027-02-30" },
    { case: "formato errado", query: "from=03/02/2027&to=2027-02-03" },
    { case: "to antes de from", query: "from=2027-02-05&to=2027-02-03" },
    { case: "período maior que 62 dias", query: "from=2027-02-01&to=2027-04-04" },
  ])("400 com query inválida: $case", async ({ query }) => {
    const { status, body } = await api.get<ErrorBody>(
      `/professionals/prof-helena/availability?${query}`,
    );

    expect(status).toBe(400);
    expect(body.error).toBe("VALIDATION_ERROR");
  });
});
