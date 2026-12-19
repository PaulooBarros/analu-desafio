import { describe, expect, test } from "vitest";
import { addWeeks, daysOfWeek, isCalendarDate, localDateOf, mondayOf, weekStartOf } from "./week";

const SAO_PAULO = "America/Sao_Paulo"; // UTC-3
const MANAUS = "America/Manaus"; // UTC-4

describe("localDateOf", () => {
  test("devolve a data no fuso da clínica, não em UTC", () => {
    // 02:59 de segunda em UTC = 23:59 de domingo em São Paulo.
    expect(localDateOf("2027-02-08T02:59:00Z", SAO_PAULO)).toBe("2027-02-07");
  });

  test("recusa instante inválido", () => {
    expect(() => localDateOf("ontem", SAO_PAULO)).toThrow("instante inválido");
  });
});

describe("weekStartOf", () => {
  test("a semana começa na segunda-feira", () => {
    // qua 03/02/2027 12:00 em São Paulo.
    expect(weekStartOf("2027-02-03T15:00:00Z", SAO_PAULO)).toBe("2027-02-01");
  });

  test("segunda 00:00 já é da semana nova", () => {
    expect(weekStartOf("2027-02-01T03:00:00Z", SAO_PAULO)).toBe("2027-02-01");
  });

  test("domingo 23:59 no fuso da clínica ainda é da semana anterior", () => {
    // Em UTC já é segunda (08/02), mas na clínica ainda é domingo.
    expect(weekStartOf("2027-02-08T02:59:00Z", SAO_PAULO)).toBe("2027-02-01");
  });

  test("o mesmo instante cai em semanas diferentes conforme o fuso da clínica", () => {
    // 03:30 UTC de segunda: 00:30 de segunda em São Paulo, 23:30 de domingo em Manaus.
    expect(weekStartOf("2027-02-08T03:30:00Z", SAO_PAULO)).toBe("2027-02-08");
    expect(weekStartOf("2027-02-08T03:30:00Z", MANAUS)).toBe("2027-02-01");
  });
});

describe("mondayOf", () => {
  test("devolve a segunda-feira da semana da data", () => {
    expect(mondayOf("2027-02-01")).toBe("2027-02-01");
    expect(mondayOf("2027-02-03")).toBe("2027-02-01");
    expect(mondayOf("2027-02-07")).toBe("2027-02-01");
  });
});

describe("daysOfWeek", () => {
  test("lista os 7 dias de segunda a domingo", () => {
    expect(daysOfWeek("2027-02-01")).toEqual([
      "2027-02-01",
      "2027-02-02",
      "2027-02-03",
      "2027-02-04",
      "2027-02-05",
      "2027-02-06",
      "2027-02-07",
    ]);
  });

  test("atravessa a virada do mês", () => {
    expect(daysOfWeek("2027-03-29")).toEqual([
      "2027-03-29",
      "2027-03-30",
      "2027-03-31",
      "2027-04-01",
      "2027-04-02",
      "2027-04-03",
      "2027-04-04",
    ]);
  });
});

describe("addWeeks", () => {
  test("avança e volta semanas", () => {
    expect(addWeeks("2027-02-03", 1)).toBe("2027-02-10");
    expect(addWeeks("2027-02-03", -1)).toBe("2027-01-27");
  });

  test("atravessa a virada do ano", () => {
    expect(addWeeks("2026-12-28", 1)).toBe("2027-01-04");
  });
});

describe("isCalendarDate", () => {
  test.each(["2027-02-03", "2028-02-29"])("aceita %s", (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  test.each([
    ["dia que não existe", "2027-02-31"],
    ["29/02 em ano que não é bissexto", "2027-02-29"],
    ["sem os zeros", "2027-2-3"],
    ["com hora", "2027-02-03T10:00"],
    ["texto qualquer", "ontem"],
    ["vazio", ""],
  ])("recusa %s (%s)", (_name, value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
});
