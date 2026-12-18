// Relógio injetável. As regras de negócio recebem o "agora" como parâmetro; quem decide de onde
// ele vem é o app: em produção, o relógio do sistema; nos testes, um instante fixo.
import { DateTime } from "luxon";

export interface Clock {
  /** Instante atual em ISO UTC, ex.: "2027-02-01T10:00:00.000Z". */
  now(): string;
}

/** O único lugar da API que lê a hora real. */
export const systemClock: Clock = {
  now: () => DateTime.utc().toISO(),
};

/** Relógio parado num instante: torna testes e seed reproduzíveis. */
export function fixedClock(iso: string): Clock {
  return { now: () => iso };
}
