import type { Appointment } from "@analu/shared";
import { DateTime } from "luxon";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FakeApiError, createFakeApi, type FakeApiOptions } from "./fake-api";

// qua 03/02/2027 12:00 em São Paulo.
const NOW = "2027-02-03T15:00:00Z";

/** API sem latência e sem falha: os testes de regra não esperam nem quebram por acaso. */
function quietApi(options: FakeApiOptions = {}) {
  return createFakeApi({
    seed: 2027,
    now: () => NOW,
    latency: { min: 0, max: 0 },
    failureRate: 0,
    ...options,
  });
}

const millis = (iso: string) => DateTime.fromISO(iso).toMillis();

async function findBy(
  api: ReturnType<typeof quietApi>,
  predicate: (appointment: Appointment) => boolean,
) {
  const week = await api.listAppointments({ weekStart: "2027-02-01" });
  const found = week.find(predicate);
  if (!found) throw new Error("fixture: nenhuma consulta atende ao critério");
  return found;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("listAppointments", () => {
  test("devolve só as consultas da semana pedida, em ordem de início", async () => {
    const api = quietApi();

    const week = await api.listAppointments({ weekStart: "2027-02-01" });

    expect(week.length).toBeGreaterThan(0);
    for (const appointment of week) {
      expect(millis(appointment.startsAt)).toBeGreaterThanOrEqual(
        millis("2027-02-01T00:00:00-03:00"),
      );
      expect(millis(appointment.startsAt)).toBeLessThan(millis("2027-02-08T00:00:00-03:00"));
    }
    const starts = week.map((a) => millis(a.startsAt));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  test("filtra por profissional", async () => {
    const api = quietApi();

    const week = await api.listAppointments({
      weekStart: "2027-02-01",
      professionalId: "prof-rafael",
    });

    expect(week.length).toBeGreaterThan(0);
    expect(week.every((a) => a.professionalId === "prof-rafael")).toBe(true);
  });

  test("devolve cópias: mexer no resultado não altera os dados da API", async () => {
    const api = quietApi();
    const [first] = await api.listAppointments({ weekStart: "2027-02-01" });

    first!.patientName = "Alterado no componente";

    const [again] = await api.listAppointments({ weekStart: "2027-02-01" });
    expect(again!.patientName).not.toBe("Alterado no componente");
  });
});

describe("listProfessionals", () => {
  test("lista os profissionais fictícios", async () => {
    const professionals = await quietApi().listProfessionals();

    expect(professionals.map((p) => p.id)).toEqual(["prof-helena", "prof-rafael"]);
  });
});

describe("listServices", () => {
  test("lista os serviços com nome e duração", async () => {
    const services = await quietApi().listServices();

    expect(services).toEqual([
      { id: "consulta", name: "Consulta", durationMinutes: 30 },
      { id: "retorno", name: "Retorno", durationMinutes: 15 },
      { id: "procedimento", name: "Procedimento", durationMinutes: 60 },
    ]);
  });

  test("também passa pela falha simulada", async () => {
    await expect(quietApi({ failureRate: 1 }).listServices()).rejects.toBeInstanceOf(FakeApiError);
  });
});

describe("updateStatus", () => {
  test("confirma uma consulta pendente futura e a mudança persiste", async () => {
    const api = quietApi();
    const pending = await findBy(
      api,
      (a) => a.status === "pending" && millis(a.startsAt) > millis(NOW),
    );

    const updated = await api.updateStatus(pending.id, "confirmed");

    expect(updated.status).toBe("confirmed");
    const again = await findBy(api, (a) => a.id === pending.id);
    expect(again.status).toBe("confirmed");
  });

  test("recusa mudança que o menu não permite, com o motivo da regra", async () => {
    const api = quietApi();
    const cancelled = await findBy(api, (a) => a.status === "cancelled");

    await expect(api.updateStatus(cancelled.id, "confirmed")).rejects.toThrow("Consulta cancelada");
  });

  test("recusa id inexistente", async () => {
    await expect(quietApi().updateStatus("nao-existe", "confirmed")).rejects.toThrow(
      "Consulta não encontrada",
    );
  });
});

describe("reschedule", () => {
  test("move a consulta mantendo a duração e volta para pendente", async () => {
    const api = quietApi();
    const confirmed = await findBy(
      api,
      (a) => a.status === "confirmed" && millis(a.startsAt) > millis(NOW),
    );
    const duration = millis(confirmed.endsAt) - millis(confirmed.startsAt);

    // Sábado: o gerador só cria consultas de segunda a sexta, então o horário está livre.
    const moved = await api.reschedule(confirmed.id, "2027-02-06T10:00:00-03:00");

    expect(millis(moved.startsAt)).toBe(millis("2027-02-06T10:00:00-03:00"));
    expect(millis(moved.endsAt) - millis(moved.startsAt)).toBe(duration);
    expect(moved.status).toBe("pending");
  });

  test("recusa horário que sobrepõe outra consulta do mesmo profissional", async () => {
    const api = quietApi();
    const week = await api.listAppointments({ weekStart: "2027-02-01" });
    const future = week.filter((a) => a.status !== "cancelled" && a.status !== "done");
    // Duas consultas ativas do mesmo profissional: tenta pôr a primeira no horário da segunda.
    const [a, b] = future.filter((x) => x.professionalId === future[0]!.professionalId);

    await expect(api.reschedule(a!.id, b!.startsAt)).rejects.toThrow("horário já ocupado");
  });

  test("recusa remarcar consulta já realizada", async () => {
    const api = quietApi();
    const done = await findBy(api, (a) => a.status === "done");

    await expect(api.reschedule(done.id, "2027-02-06T10:00:00-03:00")).rejects.toThrow(
      "Consulta já realizada",
    );
  });
});

describe("falhas e latência simuladas", () => {
  test("com taxa de falha 100%, toda operação falha com FakeApiError", async () => {
    const api = quietApi({ failureRate: 1 });

    await expect(api.listProfessionals()).rejects.toBeInstanceOf(FakeApiError);
    await expect(api.listAppointments({ weekStart: "2027-02-01" })).rejects.toThrow(
      "Falha simulada",
    );
    await expect(api.updateStatus("qualquer", "confirmed")).rejects.toBeInstanceOf(FakeApiError);
  });

  test("a falha acontece antes de gravar: a consulta continua como estava", async () => {
    // O sorteio de falha é comparado com a taxa (50%): 0.9 passa, 0 falha.
    let roll = 0.9;
    const api = quietApi({ failureRate: 0.5, random: () => roll });
    const pending = await findBy(
      api,
      (a) => a.status === "pending" && millis(a.startsAt) > millis(NOW),
    );

    roll = 0;
    await expect(api.updateStatus(pending.id, "confirmed")).rejects.toBeInstanceOf(FakeApiError);

    roll = 0.9;
    const after = await findBy(api, (a) => a.id === pending.id);
    expect(after.status).toBe("pending");
  });

  test("espera a latência sorteada entre o mínimo e o máximo antes de responder", async () => {
    vi.useFakeTimers();
    const api = quietApi({ latency: { min: 200, max: 800 }, random: () => 0.5 }); // 200 + 0.5 × 600
    let done = false;

    const request = api.listProfessionals().then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await request;
    expect(done).toBe(true);
  });

  test("sem taxa informada, usa NEXT_PUBLIC_FAKE_API_FAILURE_RATE", async () => {
    vi.stubEnv("NEXT_PUBLIC_FAKE_API_FAILURE_RATE", "1");
    const api = createFakeApi({ seed: 2027, now: () => NOW, latency: { min: 0, max: 0 } });

    await expect(api.listProfessionals()).rejects.toBeInstanceOf(FakeApiError);
  });
});
