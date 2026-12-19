import { describe, expect, test } from "bun:test";
import type { Appointment, Clinic, Professional } from "../types";
import { checkSlot, type SlotCheck } from "./check-slot";
import { NOW, clinic, makeAppointment, professional } from "./test-fixtures";

interface CheckOptions {
  durationMinutes?: number;
  appointments?: Appointment[];
  clinic?: Clinic;
  professional?: Professional;
  isOverride?: boolean;
}

/** Atalho: checa um início (horário de São Paulo) com a clínica e a profissional padrão. */
function check(startsAt: string, options: CheckOptions = {}) {
  return checkSlot({
    clinic: options.clinic ?? clinic,
    professional: options.professional ?? professional,
    appointments: options.appointments ?? [],
    startsAt,
    durationMinutes: options.durationMinutes ?? 30,
    now: NOW,
    isOverride: options.isOverride,
  });
}

const FREE: SlotCheck = { ok: true };
const OUTSIDE_HOURS: SlotCheck = {
  ok: false,
  code: "OUTSIDE_WORKING_HOURS",
  reason: "fora do horário de atendimento",
};
const TAKEN: SlotCheck = { ok: false, code: "SLOT_TAKEN", reason: "horário já ocupado" };

describe("checkSlot — horário de atendimento", () => {
  test("aceita slot dentro do expediente e sem conflitos", () => {
    expect(check("2027-02-03T09:00:00-03:00")).toEqual(FREE);
  });

  test("recusa consulta que começa dentro do expediente e termina depois dele", () => {
    expect(check("2027-02-03T17:45:00-03:00")).toEqual(OUTSIDE_HOURS);
  });

  test("usa a duração informada: 60 min às 11:30 invade o almoço, 30 min não", () => {
    expect(check("2027-02-03T11:30:00-03:00", { durationMinutes: 60 })).toEqual(OUTSIDE_HOURS);
    expect(check("2027-02-03T11:30:00-03:00", { durationMinutes: 30 })).toEqual(FREE);
  });

  test("aceita consulta que termina exatamente no fim do expediente", () => {
    expect(check("2027-02-03T17:30:00-03:00")).toEqual(FREE);
  });

  test("recusa consulta antes do início do expediente", () => {
    expect(check("2027-02-03T07:30:00-03:00")).toEqual(OUTSIDE_HOURS);
  });

  test("recusa consulta que invade o intervalo de almoço", () => {
    expect(check("2027-02-03T11:45:00-03:00")).toEqual(OUTSIDE_HOURS);
  });

  test("recusa consulta durante o almoço", () => {
    expect(check("2027-02-03T12:30:00-03:00")).toEqual(OUTSIDE_HOURS);
  });

  test("aceita consulta que termina exatamente quando o almoço começa", () => {
    expect(check("2027-02-03T11:30:00-03:00")).toEqual(FREE);
  });

  test("aceita consulta que começa exatamente quando o almoço termina", () => {
    expect(check("2027-02-03T14:00:00-03:00")).toEqual(FREE);
  });

  test("recusa domingo, dia sem atendimento", () => {
    expect(check("2027-02-07T09:00:00-03:00")).toEqual(OUTSIDE_HOURS);
  });

  test("interpreta instante em UTC no fuso da clínica (12:00Z = 09:00 em São Paulo)", () => {
    expect(check("2027-02-03T12:00:00Z")).toEqual(FREE);
    // 21:00Z = 18:00 em São Paulo, já fora do expediente
    expect(check("2027-02-03T21:00:00Z")).toEqual(OUTSIDE_HOURS);
  });
});

describe("checkSlot — bloqueios", () => {
  const CARNAVAL: SlotCheck = { ok: false, code: "BLOCKED", reason: "data indisponível: Carnaval" };

  test("recusa bloqueio de vários dias da clínica, do primeiro ao último dia", () => {
    expect(check("2027-02-15T10:00:00-03:00")).toEqual(CARNAVAL);
    expect(check("2027-02-16T10:00:00-03:00")).toEqual(CARNAVAL);
    expect(check("2027-02-17T10:00:00-03:00")).toEqual(CARNAVAL);
  });

  test("aceita o dia seguinte ao fim do bloqueio", () => {
    expect(check("2027-02-18T10:00:00-03:00")).toEqual(FREE);
  });

  test("recusa bloqueio de dia inteiro do profissional (férias)", () => {
    expect(check("2027-02-24T10:00:00-03:00")).toEqual({
      ok: false,
      code: "BLOCKED",
      reason: "data indisponível: Férias",
    });
  });

  test("bloqueio de meio período (14:00–16:00) recusa só os horários que o tocam", () => {
    const MEETING: SlotCheck = { ok: false, code: "BLOCKED", reason: "data indisponível: Reunião" };

    expect(check("2027-02-04T14:00:00-03:00")).toEqual(MEETING);
    expect(check("2027-02-04T15:30:00-03:00")).toEqual(MEETING);
    expect(check("2027-02-04T16:00:00-03:00")).toEqual(FREE);
    expect(check("2027-02-04T10:00:00-03:00")).toEqual(FREE);
  });

  test("consulta que começa antes do bloqueio parcial e entra nele é recusada", () => {
    // Sem almoço na quinta, para a consulta poder começar antes das 14:00.
    const noLunch = {
      ...professional,
      workingHours: { ...professional.workingHours, thu: [{ start: "08:00", end: "18:00" }] },
    };

    expect(check("2027-02-04T13:45:00-03:00", { professional: noLunch })).toEqual({
      ok: false,
      code: "BLOCKED",
      reason: "data indisponível: Reunião",
    });
    // Termina exatamente quando o bloqueio começa: não toca.
    expect(check("2027-02-04T13:30:00-03:00", { professional: noLunch })).toEqual(FREE);
  });
});

describe("checkSlot — conflito com outras consultas", () => {
  // Consulta confirmada das 10:00 às 10:30 em São Paulo, gravada em UTC como no banco.
  const confirmed = makeAppointment({
    startsAt: "2027-02-03T13:00:00Z",
    endsAt: "2027-02-03T13:30:00Z",
  });

  test("recusa horário de consulta confirmada", () => {
    expect(check("2027-02-03T10:00:00-03:00", { appointments: [confirmed] })).toEqual(TAKEN);
  });

  test("recusa sobreposição parcial com consulta existente", () => {
    expect(check("2027-02-03T10:15:00-03:00", { appointments: [confirmed] })).toEqual(TAKEN);
  });

  test("consulta que termina às 10:00 não conflita com a que começa às 10:00", () => {
    expect(check("2027-02-03T09:30:00-03:00", { appointments: [confirmed] })).toEqual(FREE);
    expect(check("2027-02-03T10:30:00-03:00", { appointments: [confirmed] })).toEqual(FREE);
  });

  test("consulta cancelada libera o horário", () => {
    const cancelled = { ...confirmed, status: "cancelled" as const };

    expect(check("2027-02-03T10:00:00-03:00", { appointments: [cancelled] })).toEqual(FREE);
  });

  test("consultas pendente, realizada e de falta também ocupam o horário", () => {
    for (const status of ["pending", "done", "no_show"] as const) {
      const appointment = { ...confirmed, status };
      expect(check("2027-02-03T10:00:00-03:00", { appointments: [appointment] })).toEqual(TAKEN);
    }
  });

  test("consulta de outro profissional no mesmo horário não conflita", () => {
    const otherProfessional = { ...confirmed, professionalId: "prof-2" };

    expect(check("2027-02-03T10:00:00-03:00", { appointments: [otherProfessional] })).toEqual(FREE);
  });
});

describe("checkSlot — antecedência mínima e horizonte", () => {
  // NOW = seg 01/02/2027 07:00 e antecedência de 120 min → o primeiro horário possível é 09:00.

  test("aceita horário exatamente no limite da antecedência mínima", () => {
    expect(check("2027-02-01T09:00:00-03:00")).toEqual(FREE);
  });

  test("recusa horário 1 minuto antes do limite da antecedência mínima", () => {
    expect(check("2027-02-01T08:59:00-03:00")).toEqual({
      ok: false,
      code: "MIN_ADVANCE",
      reason: "antecedência mínima de 2h",
    });
  });

  test("mensagem de antecedência usa minutos quando não é hora cheia", () => {
    const shortNotice = { ...clinic, minAdvanceMinutes: 30 };

    expect(check("2027-02-01T07:15:00-03:00", { clinic: shortNotice })).toEqual({
      ok: false,
      code: "MIN_ADVANCE",
      reason: "antecedência mínima de 30 min",
    });
  });

  test("aceita o último dia do horizonte (hoje + 60 dias = sex 02/04/2027)", () => {
    expect(check("2027-04-02T17:30:00-03:00")).toEqual(FREE);
  });

  test("recusa o dia seguinte ao último dia do horizonte", () => {
    expect(check("2027-04-03T09:00:00-03:00")).toEqual({
      ok: false,
      code: "OUTSIDE_HORIZON",
      reason: "fora do horizonte de 60 dias",
    });
  });
});

describe("checkSlot — ordem dos motivos (vale a primeira regra que falha)", () => {
  const confirmedDuringCarnaval = makeAppointment({
    startsAt: "2027-02-16T13:00:00Z", // 10:00 em São Paulo
    endsAt: "2027-02-16T13:30:00Z",
  });

  test.each([
    {
      case: "antecedência vence horário de atendimento",
      startsAt: "2027-02-01T07:30:00-03:00",
      code: "MIN_ADVANCE",
      reason: "antecedência mínima de 2h",
    },
    {
      case: "horizonte vence domingo sem atendimento",
      startsAt: "2027-04-04T09:00:00-03:00",
      code: "OUTSIDE_HORIZON",
      reason: "fora do horizonte de 60 dias",
    },
    {
      case: "horário de atendimento vence bloqueio",
      startsAt: "2027-02-16T12:30:00-03:00",
      code: "OUTSIDE_WORKING_HOURS",
      reason: "fora do horário de atendimento",
    },
    {
      case: "bloqueio vence horário ocupado",
      startsAt: "2027-02-16T10:00:00-03:00",
      code: "BLOCKED",
      reason: "data indisponível: Carnaval",
    },
  ])("$case", ({ startsAt, code, reason }) => {
    expect(check(startsAt, { appointments: [confirmedDuringCarnaval] })).toEqual({
      ok: false,
      code,
      reason,
    });
  });
});

describe("checkSlot — encaixe (isOverride)", () => {
  // Encaixe: a clínica marca de propósito fora das regras 1 a 3, com motivo registrado.
  test.each([
    { case: "antes da antecedência mínima", startsAt: "2027-02-01T07:30:00-03:00" },
    { case: "depois do horizonte", startsAt: "2027-04-05T09:00:00-03:00" },
    { case: "domingo, sem expediente", startsAt: "2027-02-07T10:00:00-03:00" },
    { case: "na hora do almoço", startsAt: "2027-02-03T12:30:00-03:00" },
    { case: "no Carnaval (bloqueio da clínica)", startsAt: "2027-02-16T10:00:00-03:00" },
    { case: "na reunião (bloqueio de meio período)", startsAt: "2027-02-04T14:30:00-03:00" },
  ])("aceita encaixe $case", ({ startsAt }) => {
    expect(check(startsAt, { isOverride: true })).toEqual(FREE);
  });

  test("encaixe sobreposto a outra consulta continua recusado", () => {
    const appointments = [
      makeAppointment({ startsAt: "2027-02-07T13:00:00Z", endsAt: "2027-02-07T13:30:00Z" }),
    ];

    // Domingo 10:15 em São Paulo: fora do expediente (o encaixe libera), mas em cima da
    // consulta das 10:00 (o encaixe não libera).
    expect(check("2027-02-07T10:15:00-03:00", { isOverride: true, appointments })).toEqual(TAKEN);
  });

  test("sem isOverride, as regras continuam valendo", () => {
    expect(check("2027-02-07T10:00:00-03:00", { isOverride: false })).toEqual(OUTSIDE_HOURS);
  });
});

describe("checkSlot — entrada inválida", () => {
  test("lança erro quando o início não é um instante ISO válido", () => {
    expect(() => check("03/02/2027 09:00")).toThrow("instante inválido");
  });
});
