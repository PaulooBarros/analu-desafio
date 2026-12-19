// Busca os dados da agenda com TanStack Query e resume tudo num estado só para a tela:
// carregando, erro ou pronto.
import type { Appointment, Service } from "@analu/shared";
import { useQuery } from "@tanstack/react-query";
import type { FakeApi, ProfessionalSummary } from "@/lib/fake-api";

/** O que a tela da agenda usa da API. Os testes passam um objeto só com estas funções. */
export type AgendaApi = Pick<
  FakeApi,
  "listAppointments" | "listProfessionals" | "listServices" | "updateStatus" | "reschedule"
>;

export type AgendaData =
  | { status: "loading"; professionals: ProfessionalSummary[] }
  | { status: "error"; professionals: ProfessionalSummary[]; retry: () => void }
  | {
      status: "ready";
      professionals: ProfessionalSummary[];
      appointments: Appointment[];
      services: Service[];
    };

export function useAgendaData(api: AgendaApi, weekStart: string): AgendaData {
  // A semana inteira vem de uma vez; profissional, status e busca filtram aqui no navegador.
  const appointments = useQuery({
    queryKey: ["appointments", weekStart],
    queryFn: () => api.listAppointments({ weekStart }),
  });
  const professionals = useQuery({
    queryKey: ["professionals"],
    queryFn: () => api.listProfessionals(),
  });
  const services = useQuery({
    queryKey: ["services"],
    queryFn: () => api.listServices(),
  });

  // Os profissionais vão separados: o <select> não pode perder as opções enquanto outra
  // semana carrega (senão o filtro escolhido "some" da tela).
  const professionalList = professionals.data ?? [];

  // Com os três dados em mãos, a tela está pronta, mesmo que uma atualização em segundo plano
  // tenha falhado: melhor mostrar o que já temos do que trocar a lista por um erro.
  if (appointments.data && professionals.data && services.data) {
    return {
      status: "ready",
      professionals: professionalList,
      appointments: appointments.data,
      services: services.data,
    };
  }

  const failed = [appointments, professionals, services].filter((query) => query.isError);
  if (failed.length > 0) {
    return {
      status: "error",
      professionals: professionalList,
      // Tenta de novo só o que falhou; o que já carregou fica no cache.
      retry: () => {
        for (const query of failed) query.refetch();
      },
    };
  }

  return { status: "loading", professionals: professionalList };
}
