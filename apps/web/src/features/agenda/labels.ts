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

/**
 * Opções do filtro de status, com os textos do enunciado (plural, como num filtro).
 * O tipo StatusFilter no value faz o Select devolver um StatusFilter no onChange, sem "as".
 */
export const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Aguardando confirmação" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "done", label: "Realizadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "no_show", label: "Não compareceu" },
];
