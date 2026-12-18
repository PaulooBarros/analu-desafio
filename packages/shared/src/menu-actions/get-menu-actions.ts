// Regras do menu de ações (⋯) de uma consulta. Função pura: o "agora" é injetado.
//
// | Ação           | Habilitada quando                                     |
// |----------------|-------------------------------------------------------|
// | Confirmar      | status pending e o horário ainda não passou           |
// | Remarcar       | status não é cancelled nem done                       |
// | Cancelar       | status não é cancelled nem done                       |
// | Realizada      | horário já passou e status é pending ou confirmed     |
// | Não compareceu | horário já passou e status é pending ou confirmed     |
//
// "Horário já passou" = startsAt <= now (no instante exato do início, a consulta já começou).
import { DateTime } from "luxon";
import type { Appointment, AppointmentStatus } from "../types";

export type MenuActionId = "confirm" | "reschedule" | "cancel" | "mark_done" | "mark_no_show";

/** Desabilitada sempre vem com o motivo (para mostrar na tela e para o leitor de tela). */
export type MenuAction = { id: MenuActionId; label: string } & (
  { disabled: false; reasonIfDisabled: null } | { disabled: true; reasonIfDisabled: string }
);

/** Motivo de bloqueio quando o próprio status já encerra a ação. */
const CLOSED_STATUS_REASON = {
  cancelled: "Consulta cancelada",
  done: "Consulta já realizada",
  no_show: "Paciente não compareceu",
} as const satisfies Partial<Record<AppointmentStatus, string>>;

/** Sempre as 5 ações, na mesma ordem; as que não se aplicam vêm desabilitadas com o motivo. */
export function getMenuActions(
  appointment: Pick<Appointment, "status" | "startsAt">,
  now: string,
): MenuAction[] {
  const { status } = appointment;
  const hasStarted = toMillis(appointment.startsAt) <= toMillis(now);

  return [
    toAction("confirm", "Confirmar", confirmBlocker(status, hasStarted)),
    toAction("reschedule", "Remarcar", changeBlocker(status)),
    toAction("cancel", "Cancelar", changeBlocker(status)),
    toAction("mark_done", "Marcar como realizada", attendanceBlocker(status, hasStarted)),
    toAction("mark_no_show", "Marcar como não compareceu", attendanceBlocker(status, hasStarted)),
  ];
}

// Cada "blocker" devolve o motivo que impede a ação, ou null se ela está liberada.
// O status é olhado antes do horário: "Consulta cancelada" explica mais que "Horário já passou".

/** Confirmar: só pendente e antes do horário. */
function confirmBlocker(status: AppointmentStatus, hasStarted: boolean): string | null {
  if (status === "confirmed") return "Consulta já confirmada";
  if (status !== "pending") return CLOSED_STATUS_REASON[status];
  return hasStarted ? "Horário já passou" : null;
}

/** Remarcar e Cancelar: qualquer status menos cancelada e realizada. */
function changeBlocker(status: AppointmentStatus): string | null {
  if (status === "cancelled" || status === "done") return CLOSED_STATUS_REASON[status];
  return null;
}

/** Realizada e Não compareceu: pendente ou confirmada, e o horário já chegou. */
function attendanceBlocker(status: AppointmentStatus, hasStarted: boolean): string | null {
  if (status !== "pending" && status !== "confirmed") return CLOSED_STATUS_REASON[status];
  return hasStarted ? null : "Horário ainda não chegou";
}

function toAction(id: MenuActionId, label: string, blocker: string | null): MenuAction {
  return blocker === null
    ? { id, label, disabled: false, reasonIfDisabled: null }
    : { id, label, disabled: true, reasonIfDisabled: blocker };
}

/** Instante ISO (com offset ou Z) em milissegundos, para comparar instantes e não textos. */
function toMillis(iso: string): number {
  const instant = DateTime.fromISO(iso);
  if (!instant.isValid) {
    throw new Error(`instante inválido: ${iso}`);
  }
  return instant.toMillis();
}
