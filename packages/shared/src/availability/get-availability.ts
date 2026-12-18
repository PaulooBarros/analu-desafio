import type { DateTime } from "luxon";
import type { Appointment, Clinic, Professional, Service } from "../types";
import { checkSlot } from "./check-slot";
import { atLocalTime, localDate, parseInstant, weekdayOf } from "./time";

export interface AvailableSlot {
  /** Instante ISO com o offset da clínica, ex.: "2027-02-03T08:00:00-03:00". */
  start: string;
  end: string;
}

export interface AvailabilityDay {
  /** Dia no fuso da clínica, "YYYY-MM-DD". */
  date: string;
  /** Vazio quando não há horário livre (domingo, feriado, tudo ocupado...). */
  slots: AvailableSlot[];
}

export interface GetAvailabilityInput {
  clinic: Clinic;
  professional: Professional;
  appointments: Appointment[];
  /** Sem serviço, vale a duração padrão do profissional. */
  service?: Service;
  /** Primeiro e último dia (inclusive), "YYYY-MM-DD" no fuso da clínica. */
  from: string;
  to: string;
  /** "Agora" injetado (instante ISO). */
  now: string;
}

/**
 * Lista os horários livres de cada dia entre `from` e `to`.
 *
 * Para cada intervalo de trabalho do dia, gera candidatos a partir do início do intervalo,
 * andando de `duração` em `duração` (passo = duração do serviço), e mantém só os que o
 * checkSlot aprova. Usar o próprio checkSlot garante que o que aparece como livre é
 * exatamente o que a marcação aceita.
 */
export function getAvailability(input: GetAvailabilityInput): AvailabilityDay[] {
  const zone = input.clinic.timezone;
  const durationMinutes =
    input.service?.durationMinutes ?? input.professional.defaultDurationMinutes;

  const days: AvailabilityDay[] = [];

  // Anda dia a dia no calendário da clínica, começando à meia-noite local de `from`.
  // Datas "YYYY-MM-DD" comparam certo como texto.
  for (
    let day = parseInstant(input.from, zone);
    localDate(day) <= input.to;
    day = day.plus({ days: 1 })
  ) {
    const date = localDate(day);
    const slots: AvailableSlot[] = [];

    for (const interval of input.professional.workingHours[weekdayOf(day)]) {
      const intervalEnd = atLocalTime(date, interval.end, zone);

      for (
        let start = atLocalTime(date, interval.start, zone);
        start.plus({ minutes: durationMinutes }).toMillis() <= intervalEnd.toMillis();
        start = start.plus({ minutes: durationMinutes })
      ) {
        const result = checkSlot({
          clinic: input.clinic,
          professional: input.professional,
          appointments: input.appointments,
          startsAt: toIso(start),
          durationMinutes,
          now: input.now,
        });

        if (result.ok) {
          slots.push({
            start: toIso(start),
            end: toIso(start.plus({ minutes: durationMinutes })),
          });
        }
      }
    }

    days.push({ date, slots });
  }

  return days;
}

function toIso(instant: DateTime<true>): string {
  return instant.toISO({ suppressMilliseconds: true });
}
