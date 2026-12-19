// Estado da agenda guardado na URL (com nuqs): dia selecionado, profissional, status e busca.
// Recarregar a página mantém a tela, o link pode ser enviado a outra pessoa e o "voltar" do
// navegador desfaz a troca de dia ou de filtro.
import { createParser, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import type { AgendaFilters } from "./filters";
import { STATUS_FILTER_OPTIONS } from "./labels";
import { isCalendarDate } from "./week";

/** Dia "YYYY-MM-DD". Um valor que não é data de verdade ("2027-02-31", "ontem") vira null. */
const parseAsCalendarDate = createParser({
  parse: (value) => (isCalendarDate(value) ? value : null),
  serialize: (value: string) => value,
});

const parsers = {
  // Sem dia na URL, vale o "hoje" de quem abre a página (resolvido na tela, que conhece o agora).
  day: parseAsCalendarDate,
  professional: parseAsString.withDefault("all"),
  // Só os status do filtro; qualquer outro texto vira "Todos".
  status: parseAsStringLiteral(STATUS_FILTER_OPTIONS.map((option) => option.value)).withDefault(
    "all",
  ),
  query: parseAsString.withDefault(""),
};

export function useAgendaUrlState(today: string) {
  const [state, setState] = useQueryStates(parsers, {
    // Nomes no código em inglês; na URL, em português: ?dia=...&profissional=...&busca=...
    urlKeys: { day: "dia", professional: "profissional", query: "busca" },
    // Cada troca de dia ou de filtro vira uma entrada no histórico do navegador.
    history: "push",
  });

  const filters: AgendaFilters = { professionalId: state.professional, status: state.status };

  return {
    selectedDay: state.day ?? today,
    filters,
    query: state.query,
    // "Hoje" não vai para a URL: um link sem dia abre no hoje de quem o abre.
    // "Todos" e a busca vazia também saem dela (o nuqs tira da URL o valor padrão).
    setSelectedDay: (day: string) => setState({ day: day === today ? null : day }),
    setFilters: (filters: AgendaFilters) =>
      setState({ professional: filters.professionalId, status: filters.status }),
    // A busca troca a entrada atual do histórico: cada letra não vira um "voltar".
    setQuery: (query: string) => setState({ query }, { history: "replace" }),
  };
}
