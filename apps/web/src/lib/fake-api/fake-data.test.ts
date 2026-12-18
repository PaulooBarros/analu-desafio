import type { Appointment } from "@analu/shared";
import { DateTime } from "luxon";
import { describe, expect, test } from "vitest";
import { SERVICES, generateFakeData } from "./fake-data";

// qua 03/02/2027 12:00 em São Paulo. Semana atual: seg 01/02; anterior: 25/01; próxima: 08/02.
const NOW = "2027-02-03T15:00:00Z";
const SEED = 2027;

const data = generateFakeData({ seed: SEED, now: NOW });
const millis = (iso: string) => DateTime.fromISO(iso).toMillis();

describe("generateFakeData", () => {
  test("é determinístico: mesma seed e mesmo agora geram os mesmos dados", () => {
    expect(generateFakeData({ seed: SEED, now: NOW })).toEqual(data);
  });

  test("seed diferente gera consultas diferentes", () => {
    const other = generateFakeData({ seed: SEED + 1, now: NOW });

    expect(other.appointments).not.toEqual(data.appointments);
  });

  test("tem pelo menos 2 profissionais e 30 consultas", () => {
    expect(data.professionals.length).toBeGreaterThanOrEqual(2);
    expect(data.appointments.length).toBeGreaterThanOrEqual(30);
  });

  test("tem consultas de todos os status", () => {
    const statuses = new Set(data.appointments.map((appointment) => appointment.status));

    expect([...statuses].sort()).toEqual(["cancelled", "confirmed", "done", "no_show", "pending"]);
  });

  test("tem consultas no passado e no futuro em relação ao agora", () => {
    const now = millis(NOW);

    expect(data.appointments.some((a) => millis(a.startsAt) <= now)).toBe(true);
    expect(data.appointments.some((a) => millis(a.startsAt) > now)).toBe(true);
  });

  test("todas caem entre a segunda da semana anterior e o fim da semana seguinte (São Paulo)", () => {
    const first = millis("2027-01-25T00:00:00-03:00");
    const afterLast = millis("2027-02-15T00:00:00-03:00");

    for (const appointment of data.appointments) {
      expect(millis(appointment.startsAt)).toBeGreaterThanOrEqual(first);
      expect(millis(appointment.startsAt)).toBeLessThan(afterLast);
    }
  });

  test("as três semanas têm consultas", () => {
    const weekOf = (a: Appointment) =>
      DateTime.fromISO(a.startsAt, { zone: "America/Sao_Paulo" }).startOf("week").toISODate();

    expect(new Set(data.appointments.map(weekOf))).toEqual(
      new Set(["2027-01-25", "2027-02-01", "2027-02-08"]),
    );
  });

  test("realizada e não compareceu só existem no passado", () => {
    const now = millis(NOW);
    const attendance = data.appointments.filter(
      (a) => a.status === "done" || a.status === "no_show",
    );

    expect(attendance.length).toBeGreaterThan(0);
    expect(attendance.every((a) => millis(a.startsAt) <= now)).toBe(true);
  });

  test("o fim de cada consulta é o início mais a duração do serviço", () => {
    for (const appointment of data.appointments) {
      const service = SERVICES.find((s) => s.id === appointment.serviceId)!;
      const minutes = (millis(appointment.endsAt) - millis(appointment.startsAt)) / 60_000;

      expect(minutes).toBe(service.durationMinutes);
    }
  });

  test("consultas não canceladas do mesmo profissional nunca se sobrepõem", () => {
    const active = data.appointments.filter((a) => a.status !== "cancelled");

    for (const a of active) {
      for (const b of active) {
        if (a.id === b.id || a.professionalId !== b.professionalId) continue;
        const overlap =
          millis(a.startsAt) < millis(b.endsAt) && millis(b.startsAt) < millis(a.endsAt);
        expect(overlap).toBe(false);
      }
    }
  });

  test("ids são únicos", () => {
    const ids = data.appointments.map((a) => a.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
