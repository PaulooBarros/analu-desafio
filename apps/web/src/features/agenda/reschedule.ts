// Regra do modal de remarcar (função pura): data e hora digitadas → instante UTC validado.
// O "agora" e o fuso vêm de fora, então os testes não dependem do relógio nem do fuso da máquina.
import { DateTime } from "luxon";

export type RescheduleResult = { ok: true; startsAt: string } | { ok: false; error: string };

export function parseReschedule(
  input: { date: string; time: string },
  context: { now: string; zone: string; currentStartsAt: string },
): RescheduleResult {
  if (!input.date || !input.time) {
    return { ok: false, error: "Escolha a data e o horário." };
  }

  // A data e a hora digitadas são do relógio da clínica, não do navegador.
  const start = DateTime.fromISO(`${input.date}T${input.time}`, { zone: context.zone });
  if (!start.isValid) {
    return { ok: false, error: "Data ou horário inválido." };
  }

  // Horário que não existe (o relógio pula na entrada do horário de verão): o Luxon empurra
  // para a hora seguinte, então a data e a hora deixam de bater com o que foi digitado.
  // slice(0, 5): alguns navegadores mandam "14:30:00".
  if (start.toISODate() !== input.date || start.toFormat("HH:mm") !== input.time.slice(0, 5)) {
    return {
      ok: false,
      error: "Esse horário não existe no fuso da clínica (mudança de horário de verão).",
    };
  }

  // "Já passou" segue a mesma regra do menu: começar em "agora" ou antes conta como passado.
  if (start.toMillis() <= DateTime.fromISO(context.now).toMillis()) {
    return { ok: false, error: "Escolha um horário que ainda não passou." };
  }

  if (start.toMillis() === DateTime.fromISO(context.currentStartsAt).toMillis()) {
    return { ok: false, error: "Escolha um horário diferente do atual." };
  }

  return { ok: true, startsAt: start.toUTC().toISO()! };
}
