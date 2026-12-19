// Textos dos status, em português.
import type { AppointmentStatus } from "@analu/shared";
import type { StatusChange } from "@/lib/fake-api";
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

/** O que não deu certo, em cada mudança de status (sem o "Não foi possível"). */
const FAILED_CHANGE: Record<StatusChange, (patientName: string) => string> = {
  confirmed: (patientName) => `confirmar a consulta de ${patientName}`,
  cancelled: (patientName) => `cancelar a consulta de ${patientName}`,
  done: (patientName) => `marcar a consulta de ${patientName} como realizada`,
  no_show: (patientName) => `registrar a falta de ${patientName}`,
};

/** Aviso de quando uma mudança de status falha: a tela já mostrou a mudança e voltou atrás. */
export function statusChangeFailure(patientName: string, status: StatusChange): string {
  return `Não foi possível ${FAILED_CHANGE[status](patientName)}. A mudança foi desfeita.`;
}

/** O que mudou, em cada mudança de status. */
const CHANGED: Record<StatusChange, (patientName: string) => string> = {
  confirmed: (patientName) => `Consulta de ${patientName} confirmada`,
  cancelled: (patientName) => `Consulta de ${patientName} cancelada`,
  done: (patientName) => `Consulta de ${patientName} marcada como realizada`,
  no_show: (patientName) => `Falta de ${patientName} registrada`,
};

/**
 * Aviso de quando, com um filtro de status ligado, a consulta muda de status e some da lista.
 * Sem ele, quem olha a tela (ou ouve pelo leitor de tela) não sabe por que ela sumiu.
 */
export function statusChangeLeftList(patientName: string, status: StatusChange): string {
  return `${CHANGED[status](patientName)}. A consulta saiu da lista por causa do filtro de status.`;
}
