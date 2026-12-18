// Muda o status de uma consulta (ações do menu ⋯) e atualiza a lista na tela.
import type { Appointment, MenuActionId } from "@analu/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { StatusChange } from "@/lib/fake-api";
import type { AgendaApi } from "./use-agenda-data";

/** Status novo de cada ação do menu. "Remarcar" fica de fora: muda o horário, não o status. */
export const STATUS_FOR_ACTION = {
  confirm: "confirmed",
  cancel: "cancelled",
  mark_done: "done",
  mark_no_show: "no_show",
} as const satisfies Record<Exclude<MenuActionId, "reschedule">, StatusChange>;

export interface StatusUpdate {
  appointment: Appointment;
  status: StatusChange;
}

export function useUpdateStatus(api: AgendaApi) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ appointment, status }: StatusUpdate) => api.updateStatus(appointment.id, status),
    // Com a resposta do servidor, troca a consulta nas semanas guardadas no cache: a tela muda
    // sem buscar a semana de novo. (Mudar antes da resposta, a versão otimista, é a etapa F6.)
    onSuccess: (updated) => {
      queryClient.setQueriesData<Appointment[]>({ queryKey: ["appointments"] }, (list) =>
        list?.map((appointment) => (appointment.id === updated.id ? updated : appointment)),
      );
    },
  });
}
