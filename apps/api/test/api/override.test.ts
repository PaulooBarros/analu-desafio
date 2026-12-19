// Encaixe: POST /appointments com `override` marca fora das regras da agenda (antecedência,
// horizonte, expediente, bloqueio), grava quem fez e por quê, e deixa um registro em audit_log.
// A sobreposição com outra consulta continua proibida.
import type { Appointment, AvailabilityDay } from "@analu/shared";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { auditLog } from "../../src/db/schema";
import { createTestApi, type ErrorBody } from "../helpers/api";
import { NOW, insertFixtures } from "../helpers/fixtures";
import { prepareTestDatabase, testDb, truncateAll } from "../helpers/test-db";

const api = createTestApi();

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await truncateAll();
  await insertFixtures();
});

const OVERRIDE = {
  reason: "Paciente com dor aguda, encaixe autorizado",
  createdBy: "recepcao-ana",
};

function booking(startsAt: string, override?: unknown) {
  return {
    professionalId: "prof-helena",
    serviceId: "consulta",
    patientName: "Paciente Fictício",
    startsAt,
    ...(override === undefined ? {} : { override }),
  };
}

describe("POST /appointments com override (encaixe)", () => {
  test("encaixe no domingo é aceito, marcado como encaixe e auditado", async () => {
    const { status, body } = await api.post<Appointment>(
      "/appointments",
      booking("2027-02-07T10:00:00-03:00", OVERRIDE),
    );

    expect(status).toBe(201);
    expect(body).toMatchObject({
      isOverride: true,
      overrideReason: OVERRIDE.reason,
      createdBy: "recepcao-ana",
      startsAt: "2027-02-07T13:00:00.000Z",
    });

    // Quem, quando (relógio injetado), o quê e por quê.
    const rows = await testDb.select().from(auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.actor).toBe("recepcao-ana");
    expect(rows[0]!.action).toBe("appointment.override");
    expect(rows[0]!.entityId).toBe(body.id);
    expect(rows[0]!.occurredAt.toISOString()).toBe(new Date(NOW).toISOString());
    // Sem o nome do paciente (dado pessoal numa tabela que nunca muda).
    expect(rows[0]!.details).toEqual({
      reason: OVERRIDE.reason,
      professionalId: "prof-helena",
      startsAt: "2027-02-07T13:00:00.000Z",
      endsAt: "2027-02-07T13:30:00.000Z",
    });
  });

  test("sem override, o mesmo horário continua recusado e nada é auditado", async () => {
    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking("2027-02-07T10:00:00-03:00"),
    );

    expect(status).toBe(422);
    expect(body.reason).toBe("fora do horário de atendimento");
    expect(await testDb.select().from(auditLog)).toHaveLength(0);
  });

  test.each([
    { case: "antes da antecedência mínima", startsAt: "2027-02-01T08:00:00-03:00" },
    { case: "no Carnaval (bloqueio da clínica)", startsAt: "2027-02-16T10:00:00-03:00" },
    { case: "na hora do almoço", startsAt: "2027-02-03T12:30:00-03:00" },
  ])("encaixe também é aceito $case", async ({ startsAt }) => {
    const { status } = await api.post("/appointments", booking(startsAt, OVERRIDE));

    expect(status).toBe(201);
  });

  test("encaixe sobreposto a outra consulta é recusado com 409 e não é auditado", async () => {
    await api.post("/appointments", booking("2027-02-03T09:00:00-03:00"));

    const { status, body } = await api.post<ErrorBody>(
      "/appointments",
      booking("2027-02-03T09:15:00-03:00", OVERRIDE),
    );

    expect(status).toBe(409);
    expect(body).toEqual({ error: "SLOT_TAKEN", reason: "horário já ocupado" });
    expect(await testDb.select().from(auditLog)).toHaveLength(0);
  });

  test("10 encaixes simultâneos no mesmo horário: 1 entra, 9 recebem 409, 1 registro de auditoria", async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        api.post("/appointments", booking("2027-02-07T10:00:00-03:00", OVERRIDE)),
      ),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409, 409, 409, 409, 409]);
    expect(await testDb.select().from(auditLog)).toHaveLength(1);
  });

  test.each([
    { case: "sem motivo", override: { createdBy: "recepcao-ana" } },
    { case: "com motivo curto demais", override: { reason: "dor", createdBy: "recepcao-ana" } },
    { case: "com motivo só de espaços", override: { reason: "      ", createdBy: "recepcao-ana" } },
    { case: "sem quem fez", override: { reason: "Paciente com dor aguda" } },
  ])("encaixe $case é recusado com 400", async ({ override }) => {
    const { status } = await api.post(
      "/appointments",
      booking("2027-02-07T10:00:00-03:00", override),
    );

    expect(status).toBe(400);
    expect(await testDb.select().from(auditLog)).toHaveLength(0);
  });

  test("a disponibilidade pública não ganha horários por causa de um encaixe", async () => {
    await api.post("/appointments", booking("2027-02-03T12:30:00-03:00", OVERRIDE));

    const { body } = await api.get<{ days: AvailabilityDay[] }>(
      "/professionals/prof-helena/availability?from=2027-02-03&to=2027-02-03",
    );
    const starts = body.days[0]!.slots.map((slot) => slot.start);

    // Os mesmos 16 horários de um dia livre: o encaixe das 12:30 não abre o almoço.
    expect(starts).toHaveLength(16);
    expect(starts).not.toContain("2027-02-03T12:30:00-03:00");
  });
});
