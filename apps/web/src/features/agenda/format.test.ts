import { describe, expect, test } from "vitest";
import {
  formatAppointmentCount,
  formatDayName,
  formatDayOfMonth,
  formatTime,
  formatWeekRange,
  formatWeekdayShort,
} from "./format";

describe("formatWeekRange", () => {
  test("semana dentro de um mês", () => {
    expect(formatWeekRange("2027-02-01")).toBe("1 a 7 de fevereiro de 2027");
  });

  test("semana que atravessa o mês", () => {
    expect(formatWeekRange("2027-03-29")).toBe("29 de março a 4 de abril de 2027");
  });

  test("semana que atravessa o ano", () => {
    expect(formatWeekRange("2026-12-28")).toBe("28 de dezembro de 2026 a 3 de janeiro de 2027");
  });
});

describe("formatTime", () => {
  test("mostra a hora no fuso da clínica", () => {
    expect(formatTime("2027-02-03T12:00:00Z", "America/Sao_Paulo")).toBe("09:00");
    expect(formatTime("2027-02-03T12:00:00Z", "America/Manaus")).toBe("08:00");
  });
});

describe("formatDayName", () => {
  test("dia da semana por extenso, dia e mês", () => {
    expect(formatDayName("2027-02-01")).toBe("segunda-feira, 1 de fevereiro");
    expect(formatDayName("2027-02-06")).toBe("sábado, 6 de fevereiro");
  });
});

describe("formatWeekdayShort", () => {
  test("abreviação de três letras, sem ponto", () => {
    expect(formatWeekdayShort("2027-02-01")).toBe("seg");
    expect(formatWeekdayShort("2027-02-06")).toBe("sáb");
  });
});

describe("formatDayOfMonth", () => {
  test("número do dia, sem zero à esquerda", () => {
    expect(formatDayOfMonth("2027-02-03")).toBe("3");
    expect(formatDayOfMonth("2027-02-14")).toBe("14");
  });
});

describe("formatAppointmentCount", () => {
  test("singular e plural", () => {
    expect(formatAppointmentCount(0)).toBe("0 consultas");
    expect(formatAppointmentCount(1)).toBe("1 consulta");
    expect(formatAppointmentCount(5)).toBe("5 consultas");
  });
});
