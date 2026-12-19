import { describe, expect, test } from "vitest";
import { parseReschedule } from "./reschedule";

// qua 03/02/2027 12:00 em São Paulo.
const NOW = "2027-02-03T15:00:00Z";
// A consulta que está sendo remarcada: qua 03/02/2027 10:00 em São Paulo.
const CURRENT = "2027-02-03T13:00:00.000Z";
const SAO_PAULO = { now: NOW, zone: "America/Sao_Paulo", currentStartsAt: CURRENT };

describe("parseReschedule", () => {
  test("converte data e hora do fuso da clínica para um instante UTC", () => {
    expect(parseReschedule({ date: "2027-02-10", time: "14:30" }, SAO_PAULO)).toEqual({
      ok: true,
      startsAt: "2027-02-10T17:30:00.000Z",
    });
  });

  test("a mesma data e hora numa clínica em Manaus (UTC-4) é outro instante", () => {
    const manaus = { ...SAO_PAULO, zone: "America/Manaus" };

    expect(parseReschedule({ date: "2027-02-10", time: "14:30" }, manaus)).toEqual({
      ok: true,
      startsAt: "2027-02-10T18:30:00.000Z",
    });
  });

  test.each([
    { case: "sem data", input: { date: "", time: "14:30" } },
    { case: "sem horário", input: { date: "2027-02-10", time: "" } },
  ])("pede data e horário: $case", ({ input }) => {
    expect(parseReschedule(input, SAO_PAULO)).toEqual({
      ok: false,
      error: "Escolha a data e o horário.",
    });
  });

  test("recusa data que não existe", () => {
    expect(parseReschedule({ date: "2027-02-30", time: "10:00" }, SAO_PAULO)).toEqual({
      ok: false,
      error: "Data ou horário inválido.",
    });
  });

  test.each([
    { case: "um minuto antes de agora", time: "11:59" },
    { case: "exatamente agora", time: "12:00" },
  ])("recusa horário que já passou: $case", ({ time }) => {
    expect(parseReschedule({ date: "2027-02-03", time }, SAO_PAULO)).toEqual({
      ok: false,
      error: "Escolha um horário que ainda não passou.",
    });
  });

  test("aceita um minuto depois de agora", () => {
    expect(parseReschedule({ date: "2027-02-03", time: "12:01" }, SAO_PAULO)).toEqual({
      ok: true,
      startsAt: "2027-02-03T15:01:00.000Z",
    });
  });

  test("recusa o mesmo horário que a consulta já tem", () => {
    const later = { ...SAO_PAULO, now: "2027-02-01T10:00:00Z" };

    expect(parseReschedule({ date: "2027-02-03", time: "10:00" }, later)).toEqual({
      ok: false,
      error: "Escolha um horário diferente do atual.",
    });
  });

  test("recusa horário que não existe no fuso por causa do horário de verão", () => {
    // Nova York, 14/03/2027: às 02:00 o relógio pula para 03:00. 02:30 não existe.
    const newYork = { ...SAO_PAULO, zone: "America/New_York" };

    expect(parseReschedule({ date: "2027-03-14", time: "02:30" }, newYork)).toEqual({
      ok: false,
      error: "Esse horário não existe no fuso da clínica (mudança de horário de verão).",
    });
  });

  test("aceita o horário com segundos, como alguns navegadores mandam (14:30:00)", () => {
    expect(parseReschedule({ date: "2027-02-10", time: "14:30:00" }, SAO_PAULO)).toEqual({
      ok: true,
      startsAt: "2027-02-10T17:30:00.000Z",
    });
  });
});
