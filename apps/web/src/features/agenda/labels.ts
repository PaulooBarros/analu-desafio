// Textos dos status, em português.
import type { AppointmentStatus } from "@analu/shared";
import type { StatusFilter } from "./filters";

/** Status de uma consulta, no badge (singular). */
export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pending: "Aguardando confirmação",
  confirmed: "Confirmada",
  done: "Realizada",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

/** Opções do filtro de status, com os textos do enunciado (plural, como num filtro). */
export const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Aguardando confirmação" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "done", label: "Realizadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "no_show", label: "Não compareceu" },
];

/** O <select> devolve um texto qualquer; isto confere que é um filtro válido (sem "as" no TS). */
export function isStatusFilter(value: string): value is StatusFilter {
  return STATUS_FILTER_OPTIONS.some((option) => option.value === value);
}
