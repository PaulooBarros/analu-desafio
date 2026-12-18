import { describe, expect, test } from "bun:test";
import type { Appointment, Professional, Service } from "../types";
import { getAvailability, type AvailabilityDay } from "./get-availability";
import { NOW, clinic, makeAppointment, professional, services } from "./test-fixtures";

interface AvailabilityOptions {
  professional?: Professional;
  appointments?: Appointment[];
  service?: Service;
}

function availability(from: string, to: string, options: AvailabilityOptions = {}) {
  return getAvailability({
    clinic,
    professional: options.professional ?? professional,
    appointments: options.appointments ?? [],
    service: options.service,
    from,
    to,
    now: NOW,
  });
}

/** Só a data de um dia do resultado. */
function day(from: string, options: AvailabilityOptions = {}): AvailabilityDay {
  const [result] = availability(from, from, options);
  if (!result) throw new Error(`dia ${from} não veio no resultado`);
  return result;
}

/** Horários de início como "HH:mm", para comparar com listas escritas à mão. */
function startTimes(availabilityDay: AvailabilityDay): string[] {
  return availabilityDay.slots.map((slot) => slot.start.slice(11, 16));
}

const MORNING_30 = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30"];
const AFTERNOON_30 = ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30"];

describe("getAvailability — formato", () => {
  test("devolve todos os dias do intervalo, inclusive os sem horário livre", () => {
    const result = availability("2027-02-03", "2027-02-07");

    expect(result.map((d) => d.date)).toEqual([
      "2027-02-03",
      "2027-02-04",
      "2027-02-05",
      "2027-02-06",
      "2027-02-07",
    ]);
    expect(result.at(-1)?.slots).toEqual([]); // domingo
  });

  test("slot vem com início e fim em ISO com o offset da clínica", () => {
    expect(day("2027-02-03").slots[0]).toEqual({
      start: "2027-02-03T08:00:00-03:00",
      end: "2027-02-03T08:30:00-03:00",
    });
  });

  test("intervalo com início depois do fim devolve lista vazia", () => {
    expect(availability("2027-02-05", "2027-02-03")).toEqual([]);
  });
});

describe("getAvailability — grade de horários", () => {
  test("dia livre: slots desde o início de cada intervalo, pulando o almoço", () => {
    expect(startTimes(day("2027-02-03"))).toEqual([...MORNING_30, ...AFTERNOON_30]);
  });

  test("não oferece slot que termina depois do expediente", () => {
    const shortMorning = {
      ...professional,
      workingHours: { ...professional.workingHours, wed: [{ start: "08:00", end: "09:45" }] },
    };

    // 09:30 + 30 min terminaria 10:00, depois das 09:45
    expect(startTimes(day("2027-02-03", { professional: shortMorning }))).toEqual([
      "08:00",
      "08:30",
      "09:00",
    ]);
  });

  test("o passo dos slots é a duração do serviço (procedimento de 60 min)", () => {
    expect(startTimes(day("2027-02-03", { service: services.procedimento }))).toEqual([
      "08:00",
      "09:00",
      "10:00",
      "11:00",
      "14:00",
      "15:00",
      "16:00",
      "17:00",
    ]);
  });

  test("retorno de 15 min gera slots de 15 em 15 e cabe às 11:45", () => {
    const times = startTimes(day("2027-02-03", { service: services.retorno }));

    expect(times).toHaveLength(32);
    expect(times.slice(0, 3)).toEqual(["08:00", "08:15", "08:30"]);
    expect(times).toContain("11:45");
  });

  test("sem serviço, usa a duração padrão do profissional", () => {
    const fortyFive = { ...professional, defaultDurationMinutes: 45 };

    expect(startTimes(day("2027-02-03", { professional: fortyFive }))).toEqual([
      "08:00",
      "08:45",
      "09:30",
      "10:15",
      "11:00",
      "14:00",
      "14:45",
      "15:30",
      "16:15",
      "17:00",
    ]);
  });
});

describe("getAvailability — regras aplicadas", () => {
  test("remove horário ocupado e mantém o liberado por cancelamento", () => {
    const appointments = [
      makeAppointment({
        id: "a",
        startsAt: "2027-02-03T13:00:00Z", // 10:00 em São Paulo
        endsAt: "2027-02-03T13:30:00Z",
      }),
      makeAppointment({
        id: "b",
        status: "cancelled",
        startsAt: "2027-02-03T14:00:00Z", // 11:00 em São Paulo
        endsAt: "2027-02-03T14:30:00Z",
      }),
    ];

    const times = startTimes(day("2027-02-03", { appointments }));

    expect(times).not.toContain("10:00");
    expect(times).toContain("11:00");
    expect(times).toHaveLength(15);
  });

  test("dias de Carnaval ficam sem horários; o dia seguinte volta ao normal", () => {
    const result = availability("2027-02-15", "2027-02-18");

    expect(result.map((d) => d.slots.length)).toEqual([0, 0, 0, 16]);
  });

  test("bloqueio de meio período (14:00–16:00) tira só os horários daquele trecho", () => {
    expect(startTimes(day("2027-02-04"))).toEqual([
      ...MORNING_30,
      "16:00",
      "16:30",
      "17:00",
      "17:30",
    ]);
  });

  test("hoje só oferece horários a partir de agora + antecedência mínima (09:00)", () => {
    expect(startTimes(day("2027-02-01"))).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      ...AFTERNOON_30,
    ]);
  });

  test("último dia do horizonte tem horários; o dia seguinte, não", () => {
    const [lastDay, dayAfter] = availability("2027-04-02", "2027-04-03");

    expect(lastDay?.slots).toHaveLength(16);
    expect(dayAfter?.slots).toEqual([]); // sábado, que teria expediente de manhã
  });
});
