import type { Appointment } from "@analu/shared";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { appointments } from "../../src/db/schema";
import { createTestApi, type ErrorBody } from "../helpers/api";
import { insertFixtures } from "../helpers/fixtures";
import { prepareTestDatabase, testDb, truncateAll } from "../helpers/test-db";

const api = createTestApi();

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await truncateAll();
  await insertFixtures();
});

/** Pedido de marcação válido (qua 03/02/2027 09:00 em São Paulo); o teste troca o que precisar. */
function booking(fields: Record<string, unknown> = {}) {
  return {
    professionalId: "prof-helena",
    serviceId: "consulta",
    patientName: "Ana Souza",
    startsAt: "2027-02-03T09:00:00-03:00",
    ...fields,
  };
}

describe("POST /appointments", () => {
  test("cria a consulta pendente, com o fim calculado pela duração do serviço", async () => {
    const { status, body } = await api.post<Appointment>(
      "/appointments",
      booking({ serviceId: "procedimento" }),
    );

    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.any(String),
      professionalId: "prof-helena",
      serviceId: "procedimento",
      patientName: "Ana Souza",
      startsAt: "2027-02-03T12:00:00.000Z", // 09:00 em São Paulo, devolvido em UTC
      endsAt: "2027-02-03T13:00:00.000Z",
      status: "pending",
      isOverride: false,
    });
  });

  test.each([
    {
      case: "domingo, sem expediente",
      startsAt: "2027-02-07T09:00:00-03:00",
      reason: "fora do horário de atendimento",
    },
    {
      case: "Carnaval",
      startsAt: "2027-02-16T10:00:00-03:00",
      reason: "data indisponível: Carnaval",
    },
    {
      case: "menos de 2h de antecedência",
      startsAt: "2027-02-01T08:30:00-03:00",
      reason: "antecedência mínima de 2h",
    },
    {
      case: "depois do horizonte de 60 dias",
      startsAt: "2027-04-05T09:00:00-03:00",
      reason: "fora do horizonte de 60 dias",
    },
  ])("recusa com 422 e o motivo do domínio: $case", async ({ startsAt, reason }) => {
    const { status, body } = await api.post<ErrorBody>("/appointments", booking({ startsAt }));

    expect(status).toBe(422);
    expect(body).toEqual({ error: "SLOT_UNAVAILABLE", reason });
  });

  test("recusa com 409 quando o horário já está ocupado", async () => {
    await api.post("/appointments", booking());

    // Começa 09:15: sobrepõe a consulta das 09:00–09:30
    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking({ patientName: "Bruno Lima", startsAt: "2027-02-03T09:15:00-03:00" }),
    );

    expect(status).toBe(409);
    expect(body).toEqual({ error: "SLOT_TAKEN", reason: "horário já ocupado" });
  });

  test("404 quando o profissional não existe", async () => {
    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking({ professionalId: "prof-inexistente" }),
    );

    expect(status).toBe(404);
    expect(body).toEqual({ error: "NOT_FOUND", message: "profissional não encontrado" });
  });

  test("404 quando o serviço não existe", async () => {
    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking({ serviceId: "massagem" }),
    );

    expect(status).toBe(404);
    expect(body).toEqual({ error: "NOT_FOUND", message: "serviço não encontrado" });
  });

  test.each([
    { case: "sem nome do paciente", fields: { patientName: undefined } },
    { case: "nome só com espaços", fields: { patientName: "   " } },
    { case: "início sem fuso (ambíguo)", fields: { startsAt: "2027-02-03T09:00:00" } },
    { case: "início que não é data", fields: { startsAt: "amanhã cedo" } },
    { case: "profissional não é texto", fields: { professionalId: 42 } },
  ])("400 com payload inválido: $case", async ({ fields }) => {
    const { status, body } = await api.post<ErrorBody>("/appointments", booking(fields));

    expect(status).toBe(400);
    expect(body.error).toBe("VALIDATION_ERROR");
  });
});

describe("DELETE /appointments/:id", () => {
  test("cancela a consulta (status cancelled) sem apagar o registro", async () => {
    const { body: created } = await api.post<Appointment>("/appointments", booking());

    const { status, body } = await api.delete<Appointment>(`/appointments/${created.id}`);

    expect(status).toBe(200);
    expect(body).toMatchObject({ id: created.id, status: "cancelled" });
  });

  test("é idempotente: cancelar de novo também devolve 200", async () => {
    const { body: created } = await api.post<Appointment>("/appointments", booking());
    await api.delete(`/appointments/${created.id}`);

    const { status, body } = await api.delete<Appointment>(`/appointments/${created.id}`);

    expect(status).toBe(200);
    expect(body.status).toBe("cancelled");
  });

  test("409 ao cancelar consulta já realizada (mesma regra do menu ⋯)", async () => {
    const [done] = await testDb
      .insert(appointments)
      .values({
        professionalId: "prof-helena",
        serviceId: "consulta",
        patientName: "Gabriela Alves",
        startsAt: new Date("2027-01-27T12:00:00Z"),
        endsAt: new Date("2027-01-27T12:30:00Z"),
        status: "done",
      })
      .returning();

    const { status, body } = await api.delete<ErrorBody>(`/appointments/${done!.id}`);

    expect(status).toBe(409);
    expect(body).toEqual({ error: "CANNOT_CANCEL", reason: "Consulta já realizada" });
  });

  test("404 quando a consulta não existe", async () => {
    const { status, body } = await api.delete<ErrorBody>(
      "/appointments/7c9e6679-7425-40de-944b-e07fc1f90ae7",
    );

    expect(status).toBe(404);
    expect(body).toEqual({ error: "NOT_FOUND", message: "consulta não encontrada" });
  });

  test("400 quando o id não é um uuid", async () => {
    const { status, body } = await api.delete<ErrorBody>("/appointments/abc");

    expect(status).toBe(400);
    expect(body.error).toBe("VALIDATION_ERROR");
  });
});

describe("GET /appointments", () => {
  async function bookDefaults() {
    await api.post("/appointments", booking({ startsAt: "2027-02-03T14:00:00-03:00" }));
    await api.post("/appointments", booking({ patientName: "Bruno Lima" })); // 03/02 09:00
    const { body: toCancel } = await api.post<Appointment>(
      "/appointments",
      booking({ patientName: "Carla Dias", startsAt: "2027-02-03T10:00:00-03:00" }),
    );
    await api.delete(`/appointments/${toCancel.id}`);
    await api.post(
      "/appointments",
      booking({ patientName: "Diego Rocha", startsAt: "2027-02-04T09:00:00-03:00" }),
    );
    await api.post(
      "/appointments",
      booking({ professionalId: "prof-rafael", patientName: "Elisa Martins" }),
    );
  }

  test("lista as consultas do período [from, to) em ordem de início, inclusive canceladas", async () => {
    await bookDefaults();

    const { status, body } = await api.get<{ appointments: Appointment[] }>(
      "/appointments?professionalId=prof-helena" +
        "&from=2027-02-03T00:00:00-03:00&to=2027-02-04T00:00:00-03:00",
    );

    expect(status).toBe(200);
    expect(body.appointments.map((a) => [a.patientName, a.status])).toEqual([
      ["Bruno Lima", "pending"],
      ["Carla Dias", "cancelled"],
      ["Ana Souza", "pending"],
    ]);
  });

  test("sem professionalId, lista as consultas de todos os profissionais", async () => {
    await bookDefaults();

    const { body } = await api.get<{ appointments: Appointment[] }>(
      "/appointments?from=2027-02-03T00:00:00-03:00&to=2027-02-04T00:00:00-03:00",
    );

    expect(body.appointments.map((a) => a.patientName)).toEqual([
      "Bruno Lima",
      "Elisa Martins",
      "Carla Dias",
      "Ana Souza",
    ]);
  });

  test.each([
    { case: "sem from", query: "to=2027-02-04T00:00:00-03:00" },
    { case: "from sem fuso", query: "from=2027-02-03T00:00:00&to=2027-02-04T00:00:00-03:00" },
    { case: "to antes de from", query: "from=2027-02-04T00:00:00Z&to=2027-02-03T00:00:00Z" },
  ])("400 com query inválida: $case", async ({ query }) => {
    const { status, body } = await api.get<ErrorBody>(`/appointments?${query}`);

    expect(status).toBe(400);
    expect(body.error).toBe("VALIDATION_ERROR");
  });
});
