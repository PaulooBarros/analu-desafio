// Fuso horário de verdade: clínicas fora de São Paulo e dias de troca do horário de verão.
// Estes testes também rodam no CI com o processo em TZ=UTC e TZ=Asia/Tokyo: o resultado não
// pode depender do fuso da máquina, só do fuso da clínica.
import { describe, expect, test } from "bun:test";
import { DateTime } from "luxon";
import type { Appointment, Clinic, Professional } from "../types";
import { checkSlot } from "./check-slot";
import { getAvailability } from "./get-availability";
import { clinic, makeAppointment, professional } from "./test-fixtures";

type WorkingHours = Professional["workingHours"];

const NO_HOURS: WorkingHours = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };

function clinicIn(timezone: string): Clinic {
  return { ...clinic, timezone, blocks: [] };
}

function professionalWith(workingHours: Partial<WorkingHours>): Professional {
  return { ...professional, blocks: [], workingHours: { ...NO_HOURS, ...workingHours } };
}

/** Instante em UTC, para comparar instantes sem depender de como o offset foi escrito. */
function utc(iso: string): string {
  return DateTime.fromISO(iso, { setZone: true }).toUTC().toISO()!;
}

describe("clínica em America/Manaus (UTC-4, sem horário de verão)", () => {
  const manaus = clinicIn("America/Manaus");
  // seg 01/02/2027 07:00 em Manaus.
  const NOW = "2027-02-01T11:00:00Z";

  test("expediente das 08:00 de Manaus começa às 12:00 UTC", () => {
    const [day] = getAvailability({
      clinic: manaus,
      professional: professionalWith({ wed: [{ start: "08:00", end: "12:00" }] }),
      appointments: [],
      from: "2027-02-03",
      to: "2027-02-03",
      now: NOW,
    });

    expect(day!.slots[0]).toEqual({
      start: "2027-02-03T08:00:00-04:00",
      end: "2027-02-03T08:30:00-04:00",
    });
    expect(utc(day!.slots[0]!.start)).toBe("2027-02-03T12:00:00.000Z");
  });

  describe("o dia é o de Manaus, mesmo depois da meia-noite UTC", () => {
    // Quarta à noite, 18:00–22:00 em Manaus = 22:00Z de quarta até 02:00Z de quinta.
    const evening = professionalWith({
      wed: [{ start: "18:00", end: "22:00" }],
      thu: [{ start: "08:00", end: "12:00" }],
    });

    test("os horários da noite de quarta ficam na quarta, inclusive os que já são quinta em UTC", () => {
      const [wednesday, thursday] = getAvailability({
        clinic: manaus,
        professional: evening,
        appointments: [],
        from: "2027-02-03",
        to: "2027-02-04",
        now: NOW,
      });

      expect(wednesday!.date).toBe("2027-02-03");
      expect(wednesday!.slots.map((slot) => slot.start)).toEqual([
        "2027-02-03T18:00:00-04:00",
        "2027-02-03T18:30:00-04:00",
        "2027-02-03T19:00:00-04:00",
        "2027-02-03T19:30:00-04:00",
        "2027-02-03T20:00:00-04:00", // = 2027-02-04T00:00Z
        "2027-02-03T20:30:00-04:00",
        "2027-02-03T21:00:00-04:00",
        "2027-02-03T21:30:00-04:00",
      ]);
      // Quinta tem só o expediente da manhã de quinta.
      expect(thursday!.slots[0]!.start).toBe("2027-02-04T08:00:00-04:00");
      expect(thursday!.slots).toHaveLength(8);
    });

    test("consulta gravada em UTC às 00:00 de quinta ocupa as 20:00 de quarta", () => {
      const appointment = makeAppointment({
        professionalId: evening.id,
        startsAt: "2027-02-04T00:00:00Z",
        endsAt: "2027-02-04T00:30:00Z",
      });

      const [wednesday] = getAvailability({
        clinic: manaus,
        professional: evening,
        appointments: [appointment],
        from: "2027-02-03",
        to: "2027-02-03",
        now: NOW,
      });

      expect(wednesday!.slots.map((slot) => slot.start)).not.toContain("2027-02-03T20:00:00-04:00");
      expect(wednesday!.slots).toHaveLength(7);
    });

    test("01:00 UTC de quinta é 21:00 de quarta em Manaus: vale o expediente de quarta", () => {
      const check = (professionalUnderTest: Professional) =>
        checkSlot({
          clinic: manaus,
          professional: professionalUnderTest,
          appointments: [],
          startsAt: "2027-02-04T01:00:00Z",
          durationMinutes: 30,
          now: NOW,
        });

      expect(check(evening)).toEqual({ ok: true });
      // Só com expediente na quinta, o mesmo instante está fora do horário.
      expect(check(professionalWith({ thu: [{ start: "00:00", end: "12:00" }] }))).toEqual({
        ok: false,
        code: "OUTSIDE_WORKING_HOURS",
        reason: "fora do horário de atendimento",
      });
    });
  });
});

describe("clínica em America/New_York, nos dias de troca do horário de verão", () => {
  const newYork = clinicIn("America/New_York");
  // Plantão fictício de domingo, da meia-noite às 06:00: atravessa a hora da troca (02:00).
  const overnight = professionalWith({ sun: [{ start: "00:00", end: "06:00" }] });

  function sundaySlots(date: string, now: string, appointments: Appointment[] = []) {
    const [day] = getAvailability({
      clinic: newYork,
      professional: overnight,
      appointments,
      from: date,
      to: date,
      now,
    });
    return day!.slots;
  }

  test("14/03/2027: das 02:00 o relógio pula para as 03:00, e a hora que não existe não vira slot", () => {
    const slots = sundaySlots("2027-03-14", "2027-03-10T12:00:00-05:00");

    expect(slots.map((slot) => slot.start)).toEqual([
      "2027-03-14T00:00:00-05:00",
      "2027-03-14T00:30:00-05:00",
      "2027-03-14T01:00:00-05:00",
      "2027-03-14T01:30:00-05:00",
      "2027-03-14T03:00:00-04:00", // 30 min depois de 01:30, no relógio novo
      "2027-03-14T03:30:00-04:00",
      "2027-03-14T04:00:00-04:00",
      "2027-03-14T04:30:00-04:00",
      "2027-03-14T05:00:00-04:00",
      "2027-03-14T05:30:00-04:00",
    ]);
    // O slot das 01:30 dura 30 minutos de verdade e termina às 03:00 do relógio novo.
    expect(slots[3]!.end).toBe("2027-03-14T03:00:00-04:00");
  });

  describe("07/11/2027: das 02:00 o relógio volta para a 01:00, e essa hora acontece duas vezes", () => {
    const NOW = "2027-11-01T12:00:00-04:00";

    test("cada 30 minutos reais viram um slot: 7 horas de plantão, 14 slots, nenhum repetido", () => {
      const slots = sundaySlots("2027-11-07", NOW);
      const instants = slots.map((slot) => DateTime.fromISO(slot.start).toMillis());

      expect(slots).toHaveLength(14);
      expect(new Set(instants).size).toBe(14);
      // Um slot começa exatamente onde o anterior termina, sem buraco nem sobreposição.
      for (let i = 1; i < slots.length; i++) {
        expect(utc(slots[i]!.start)).toBe(utc(slots[i - 1]!.end));
      }
      // A 01:00 aparece duas vezes, uma em cada offset: são instantes diferentes.
      expect(slots.map((slot) => slot.start)).toEqual(
        expect.arrayContaining(["2027-11-07T01:00:00-04:00", "2027-11-07T01:00:00-05:00"]),
      );
    });

    test("consulta na primeira 01:00 não ocupa a segunda 01:00", () => {
      const firstOneAm = makeAppointment({
        professionalId: overnight.id,
        startsAt: "2027-11-07T05:00:00Z", // 01:00 com offset -04:00
        endsAt: "2027-11-07T05:30:00Z",
      });

      const starts = sundaySlots("2027-11-07", NOW, [firstOneAm]).map((slot) => slot.start);

      expect(starts).not.toContain("2027-11-07T01:00:00-04:00");
      expect(starts).toContain("2027-11-07T01:00:00-05:00");
    });
  });
});
