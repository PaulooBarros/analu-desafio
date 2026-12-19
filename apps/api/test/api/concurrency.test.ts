// Concorrência: várias marcações ao mesmo tempo para o mesmo horário.
//
// A checagem em código (checkSlot) sozinha não basta: duas requisições podem ler "horário livre"
// antes de qualquer uma gravar, e as duas gravariam. Quem garante que só uma entra é a constraint
// de exclusão do banco; a API traduz a violação dela (erro 23P01) para 409 "horário já ocupado".
import type { Appointment } from "@analu/shared";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { appointments } from "../../src/db/schema";
import { createTestApi, type ApiResponse, type ErrorBody } from "../helpers/api";
import { insertFixtures } from "../helpers/fixtures";
import { prepareTestDatabase, testDb, truncateAll } from "../helpers/test-db";

const api = createTestApi();

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await truncateAll();
  await insertFixtures();
});

/** Marcação com a Dra. Helena na qua 03/02/2027, um dia livre nos dados de teste. */
function book(patientName: string, serviceId: string, localTime: string) {
  return api.post<Appointment | ErrorBody>("/appointments", {
    professionalId: "prof-helena",
    serviceId,
    patientName,
    startsAt: `2027-02-03T${localTime}:00-03:00`,
  });
}

/** Quantas respostas vieram com cada status HTTP, ex.: { 201: 1, 409: 19 }. */
function countByStatus(responses: ApiResponse<unknown>[]) {
  const counts: Record<number, number> = {};
  for (const { status } of responses) {
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

const SLOT_TAKEN = { error: "SLOT_TAKEN", reason: "horário já ocupado" };

describe("marcações simultâneas", () => {
  test("20 pedidos ao mesmo tempo no mesmo horário: 1 criado, 19 recusados com 409", async () => {
    // Promise.all dispara os 20 pedidos antes de esperar qualquer resposta.
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) => book(`Paciente Fictício ${i + 1}`, "consulta", "10:00")),
    );

    expect(countByStatus(responses)).toEqual({ 201: 1, 409: 19 });
    for (const refused of responses.filter((response) => response.status === 409)) {
      expect(refused.body).toEqual(SLOT_TAKEN);
    }

    // No banco ficou uma linha só, e é a do pedido que recebeu 201.
    const rows = await testDb.select().from(appointments);
    const created = responses.find((response) => response.status === 201)!.body as Appointment;
    expect(rows.map((row) => row.id)).toEqual([created.id]);
  });

  test("sobreposição parcial ao mesmo tempo (10:00–10:30 e 10:15–11:15): só um entra", async () => {
    // Consulta de 30 min às 10:00 e procedimento de 60 min às 10:15. Os inícios são diferentes;
    // os intervalos se cruzam entre 10:15 e 10:30.
    const responses = await Promise.all([
      book("Ana Souza", "consulta", "10:00"),
      book("Bruno Lima", "procedimento", "10:15"),
    ]);

    expect(countByStatus(responses)).toEqual({ 201: 1, 409: 1 });
    expect(responses.find((response) => response.status === 409)!.body).toEqual(SLOT_TAKEN);
    expect(await testDb.$count(appointments)).toBe(1);
  });
});
