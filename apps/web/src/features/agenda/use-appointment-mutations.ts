// Mudanças numa consulta (ações do menu ⋯): status e remarcação. Atualizam a lista na tela.
import type { Appointment, MenuActionId } from "@analu/shared";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { StatusChange } from "@/lib/fake-api";
import type { AgendaApi } from "./use-agenda-data";

/** Status novo de cada ação do menu. "Remarcar" fica de fora: muda o horário, não o status. */
export const STATUS_FOR_ACTION = {
  confirm: "confirmed",
  cancel: "cancelled",
  mark_done: "done",
  mark_no_show: "no_show",
} as const satisfies Record<Exclude<MenuActionId, "reschedule">, StatusChange>;

/**
 * Com a resposta do servidor, troca a consulta nas semanas guardadas no cache: a tela muda sem
 * buscar a semana de novo. (Mudar antes da resposta, a versão otimista, é a etapa F6.)
 */
function replaceInCache(queryClient: QueryClient, updated: Appointment) {
  queryClient.setQueriesData<Appointment[]>({ queryKey: ["appointments"] }, (list) =>
    list?.map((appointment) => (appointment.id === updated.id ? updated : appointment)),
  );
}

export function useUpdateStatus(api: AgendaApi) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ appointment, status }: { appointment: Appointment; status: StatusChange }) =>
      api.updateStatus(appointment.id, status),
    onSuccess: (updated) => replaceInCache(queryClient, updated),
  });
}

export function useReschedule(api: AgendaApi) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ appointment, startsAt }: { appointment: Appointment; startsAt: string }) =>
      api.reschedule(appointment.id, startsAt),
    // Se a consulta foi para outra semana, ela continua na lista da semana antiga, mas com a data
    // nova: os filtros por dia já a tiram dali. A semana nova busca os dados de novo quando é
    // aberta (os dados guardados contam como antigos), e aí a consulta aparece lá.
    onSuccess: (updated) => replaceInCache(queryClient, updated),
  });
}
