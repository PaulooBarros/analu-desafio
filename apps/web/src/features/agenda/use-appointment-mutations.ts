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

/** Uma mudança de status: a consulta como estava na tela e o status escolhido. */
export interface StatusChangeRequest {
  appointment: Appointment;
  status: StatusChange;
}

/** Troca a consulta (pelo id) em todas as semanas guardadas no cache. */
function replaceInCache(queryClient: QueryClient, appointment: Appointment) {
  queryClient.setQueriesData<Appointment[]>({ queryKey: ["appointments"] }, (list) =>
    list?.map((item) => (item.id === appointment.id ? appointment : item)),
  );
}

/**
 * Mudança de status otimista: a tela muda na hora e o servidor confirma depois.
 * Se o servidor falhar, a consulta volta a ser o que era e `onFailure` avisa a tela.
 */
export function useUpdateStatus(api: AgendaApi, onFailure: (request: StatusChangeRequest) => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ appointment, status }: StatusChangeRequest) =>
      api.updateStatus(appointment.id, status),
    onMutate: async ({ appointment, status }) => {
      // Uma busca da semana que já estava a caminho poderia chegar depois e apagar a mudança.
      await queryClient.cancelQueries({ queryKey: ["appointments"] });
      replaceInCache(queryClient, { ...appointment, status });
    },
    // Desfaz só esta consulta, voltando à versão que a tela mostrava quando a ação foi escolhida.
    // Restaurar a lista inteira apagaria outra mudança feita enquanto esta esperava resposta.
    onError: (_error, request) => {
      replaceInCache(queryClient, request.appointment);
      onFailure(request);
    },
    // A resposta traz a consulta como o servidor gravou: ela substitui a versão otimista.
    onSuccess: (updated) => replaceInCache(queryClient, updated),
  });
}

/**
 * Remarcação: espera o servidor, sem ser otimista. Se ele recusar ("horário já ocupado"), o
 * motivo aparece no próprio modal, com a pessoa ainda escolhendo o horário.
 */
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
