import type { Appointment } from "@analu/shared";
import { describe, expect, test } from "vitest";
import {
  appointmentsOnDay,
  countByDay,
  filterAppointments,
  normalizeText,
  searchByPatient,
} from "./filters";

const ZONE = "America/Sao_Paulo";

/** Consulta com o mínimo que importa para os filtros; o resto tem valor padrão. */
function appointment(overrides: Partial<Appointment> & Pick<Appointment, "id">): Appointment {
  return {
    professionalId: "prof-helena",
    serviceId: "consulta",
    patientName: "Paciente Fictício",
    startsAt: "2027-02-01T12:00:00Z",
    endsAt: "2027-02-01T12:30:00Z",
    status: "pending",
    isOverride: false,
    ...overrides,
  };
}

describe("filterAppointments", () => {
  const list = [
    appointment({ id: "a", professionalId: "prof-helena", status: "pending" }),
    appointment({ id: "b", professionalId: "prof-rafael", status: "pending" }),
    appointment({ id: "c", professionalId: "prof-helena", status: "confirmed" }),
  ];
  const ids = (result: Appointment[]) => result.map((a) => a.id);

  test("com 'todos' nos dois filtros, devolve tudo", () => {
    expect(ids(filterAppointments(list, { professionalId: "all", status: "all" }))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  test("filtra por profissional", () => {
    expect(ids(filterAppointments(list, { professionalId: "prof-helena", status: "all" }))).toEqual(
      ["a", "c"],
    );
  });

  test("filtra por status", () => {
    expect(ids(filterAppointments(list, { professionalId: "all", status: "pending" }))).toEqual([
      "a",
      "b",
    ]);
  });

  test("combina os dois filtros", () => {
    expect(
      ids(filterAppointments(list, { professionalId: "prof-helena", status: "pending" })),
    ).toEqual(["a"]);
  });
});

describe("countByDay", () => {
  const days = ["2027-02-01", "2027-02-02", "2027-02-03"];

  test("conta as consultas de cada dia e inclui os dias sem consulta", () => {
    const list = [
      appointment({ id: "a", startsAt: "2027-02-01T12:00:00Z" }),
      appointment({ id: "b", startsAt: "2027-02-01T13:00:00Z" }),
      appointment({ id: "c", startsAt: "2027-02-03T12:00:00Z" }),
    ];

    expect(countByDay(list, days, ZONE)).toEqual({
      "2027-02-01": 2,
      "2027-02-02": 0,
      "2027-02-03": 1,
    });
  });

  test("usa o dia no fuso da clínica", () => {
    // 01:00 UTC de terça = 22:00 de segunda em São Paulo.
    const list = [appointment({ id: "a", startsAt: "2027-02-02T01:00:00Z" })];

    expect(countByDay(list, days, ZONE)["2027-02-01"]).toBe(1);
    expect(countByDay(list, days, ZONE)["2027-02-02"]).toBe(0);
  });

  test("ignora consultas fora dos dias pedidos", () => {
    const list = [appointment({ id: "a", startsAt: "2027-02-10T12:00:00Z" })];

    expect(countByDay(list, days, ZONE)).toEqual({
      "2027-02-01": 0,
      "2027-02-02": 0,
      "2027-02-03": 0,
    });
  });
});

describe("appointmentsOnDay", () => {
  test("devolve só as consultas do dia, em ordem de horário", () => {
    const list = [
      appointment({ id: "tarde", startsAt: "2027-02-01T17:00:00Z" }),
      appointment({ id: "outro-dia", startsAt: "2027-02-02T12:00:00Z" }),
      appointment({ id: "manha", startsAt: "2027-02-01T11:00:00Z" }),
    ];

    expect(appointmentsOnDay(list, "2027-02-01", ZONE).map((a) => a.id)).toEqual([
      "manha",
      "tarde",
    ]);
  });

  test("uma consulta às 22:00 de segunda na clínica é de segunda, mesmo sendo terça em UTC", () => {
    const list = [appointment({ id: "noite", startsAt: "2027-02-02T01:00:00Z" })];

    expect(appointmentsOnDay(list, "2027-02-01", ZONE).map((a) => a.id)).toEqual(["noite"]);
    expect(appointmentsOnDay(list, "2027-02-02", ZONE)).toEqual([]);
  });
});

describe("normalizeText", () => {
  test("ignora acento, caixa e espaços nas pontas", () => {
    expect(normalizeText("João")).toBe("joao");
    expect(normalizeText("  CONCEIÇÃO ")).toBe("conceicao");
  });
});

describe("searchByPatient", () => {
  const list = [
    appointment({ id: "joao", patientName: "João Souza" }),
    appointment({ id: "natalia", patientName: "Natália Lima" }),
    appointment({ id: "ana", patientName: "Ana Rocha" }),
  ];
  const ids = (result: Appointment[]) => result.map((a) => a.id);

  test("acha sem acento o nome que tem acento", () => {
    expect(ids(searchByPatient(list, "joao"))).toEqual(["joao"]);
  });

  test("acha com acento o nome digitado sem acento, ignorando a caixa", () => {
    expect(ids(searchByPatient(list, "NATÁLIA"))).toEqual(["natalia"]);
  });

  test("acha por parte do nome, inclusive o sobrenome", () => {
    expect(ids(searchByPatient(list, "roc"))).toEqual(["ana"]);
  });

  test("busca vazia (ou só espaços) devolve todas", () => {
    expect(ids(searchByPatient(list, ""))).toEqual(["joao", "natalia", "ana"]);
    expect(ids(searchByPatient(list, "   "))).toEqual(["joao", "natalia", "ana"]);
  });

  test("sem resultado, devolve lista vazia", () => {
    expect(searchByPatient(list, "zzz")).toEqual([]);
  });
});
