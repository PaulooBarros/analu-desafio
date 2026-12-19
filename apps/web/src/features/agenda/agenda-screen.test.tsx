import type { Appointment } from "@analu/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DateTime } from "luxon";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { describe, expect, test, vi } from "vitest";
import type { StatusChange } from "@/lib/fake-api";
import { AgendaScreen } from "./agenda-screen";
import type { AgendaApi } from "./use-agenda-data";

// qua 03/02/2027 12:00 em São Paulo.
const NOW = "2027-02-03T15:00:00Z";

const PROFESSIONALS = [
  { id: "prof-helena", name: "Dra. Helena Fictícia" },
  { id: "prof-rafael", name: "Dr. Rafael Fictício" },
];
const SERVICES = [
  { id: "consulta", name: "Consulta", durationMinutes: 30 },
  { id: "retorno", name: "Retorno", durationMinutes: 15 },
];

/** Consulta de 30 min; `start` é a hora local de São Paulo, para o teste ficar legível. */
function appointment({
  start,
  ...overrides
}: Partial<Appointment> & { id: string; patientName: string; start: string }): Appointment {
  const startsAt = DateTime.fromISO(`${start}:00-03:00`, { setZone: true });
  return {
    professionalId: "prof-helena",
    serviceId: "consulta",
    status: "pending",
    isOverride: false,
    startsAt: startsAt.toISO()!,
    endsAt: startsAt.plus({ minutes: 30 }).toISO()!,
    ...overrides,
  };
}

/** O que a "API" devolve para cada semana (chave = segunda-feira). */
const APPOINTMENTS_BY_WEEK: Record<string, Appointment[]> = {
  "2027-02-01": [
    appointment({
      id: "bruno",
      patientName: "Bruno Dias",
      start: "2027-02-01T09:00",
      status: "done",
    }),
    appointment({
      id: "ana",
      patientName: "Ana Rocha",
      start: "2027-02-03T14:00",
      status: "cancelled",
    }),
    appointment({
      id: "joao",
      patientName: "João Souza",
      start: "2027-02-03T09:00",
      status: "confirmed",
    }),
    appointment({
      id: "natalia",
      patientName: "Natália Lima",
      start: "2027-02-03T10:00",
      professionalId: "prof-rafael",
      serviceId: "retorno",
    }),
  ],
  "2027-02-08": [
    appointment({ id: "carla", patientName: "Carla Nunes", start: "2027-02-08T09:00" }),
  ],
};

function createStubApi() {
  return {
    listAppointments: vi.fn(async ({ weekStart }: { weekStart: string }) => {
      return APPOINTMENTS_BY_WEEK[weekStart] ?? [];
    }),
    listProfessionals: vi.fn(async () => PROFESSIONALS),
    listServices: vi.fn(async () => SERVICES),
    updateStatus: vi.fn(async (id: string, status: StatusChange): Promise<Appointment> => {
      const found = Object.values(APPOINTMENTS_BY_WEEK)
        .flat()
        .find((a) => a.id === id);
      if (!found) throw new Error("Consulta não encontrada");
      return { ...found, status };
    }),
    // Como a API fake: mantém a duração e volta para pendente.
    reschedule: vi.fn(async (id: string, startsAt: string) => {
      const found = Object.values(APPOINTMENTS_BY_WEEK)
        .flat()
        .find((a) => a.id === id);
      if (!found) throw new Error("Consulta não encontrada");
      const duration = DateTime.fromISO(found.endsAt).diff(DateTime.fromISO(found.startsAt));
      const endsAt = DateTime.fromISO(startsAt).plus(duration).toUTC().toISO()!;
      return { ...found, startsAt, endsAt, status: "pending" as const };
    }),
  } satisfies AgendaApi;
}

function renderAgenda(api = createStubApi(), searchParams = "") {
  // retry: false: no teste, uma falha aparece na hora, sem novas tentativas automáticas.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  // A URL do teste: começa com `searchParams`, guarda as mudanças (hasMemory) e avisa cada uma.
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory onUrlUpdate={onUrlUpdate}>
      <QueryClientProvider client={queryClient}>
        <AgendaScreen api={api} now={() => NOW} />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  /** A última atualização da URL feita pela tela. */
  const lastUrlUpdate = () => {
    const call = onUrlUpdate.mock.lastCall;
    if (!call) throw new Error("a URL não foi atualizada");
    return call[0];
  };
  return { api, user, onUrlUpdate, lastUrlUpdate };
}

const dayButton = (name: RegExp) => screen.getByRole("button", { name });

/** Uma promessa que o teste resolve ou rejeita quando quiser: simula o servidor demorando. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
describe("AgendaScreen", () => {
  test("mostra o carregamento e depois as consultas de hoje, em ordem de horário", async () => {
    renderAgenda();

    // Há duas regiões role="status" na tela (o carregamento e a dos avisos de falha).
    expect(screen.getByText("Carregando consultas…").parentElement).toHaveAttribute(
      "role",
      "status",
    );

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(
      /09:00.*João Souza.*Consulta.*Dra\. Helena Fictícia.*Confirmada/,
    );
    expect(items[1]).toHaveTextContent(
      /10:00.*Natália Lima.*Retorno.*Dr\. Rafael Fictício.*Aguardando confirmação/,
    );
    expect(items[2]).toHaveTextContent(/14:00.*Ana Rocha.*Cancelada/);
    expect(
      within(items[0]!).getByRole("button", { name: "Ações da consulta de João Souza às 09:00" }),
    ).toBeInTheDocument();
  });

  test("hoje começa selecionado e marcado como o dia atual", async () => {
    renderAgenda();
    await screen.findByText("João Souza");

    const today = dayButton(/quarta-feira, 3 de fevereiro/);
    expect(today).toHaveAttribute("aria-pressed", "true");
    expect(today).toHaveAttribute("aria-current", "date");

    const monday = dayButton(/segunda-feira, 1 de fevereiro/);
    expect(monday).toHaveAttribute("aria-pressed", "false");
    expect(monday).not.toHaveAttribute("aria-current");

    expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toBeVisible();
  });

  test("a faixa mostra quantas consultas cada dia tem", async () => {
    renderAgenda();

    expect(
      await screen.findByRole("button", { name: "quarta-feira, 3 de fevereiro, 3 consultas" }),
    ).toBeInTheDocument();
    expect(dayButton(/^segunda-feira, 1 de fevereiro, 1 consulta$/)).toBeInTheDocument();
    expect(dayButton(/^terça-feira, 2 de fevereiro, 0 consultas$/)).toBeInTheDocument();
  });

  test("clicar num dia seleciona o dia e lista as consultas dele", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.click(dayButton(/segunda-feira, 1 de fevereiro/));

    expect(dayButton(/segunda-feira, 1 de fevereiro/)).toHaveAttribute("aria-pressed", "true");
    expect(dayButton(/quarta-feira, 3 de fevereiro/)).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("heading", { name: "segunda-feira, 1 de fevereiro" })).toBeVisible();
    expect(screen.getByText("Bruno Dias")).toBeInTheDocument();
    expect(screen.queryByText("João Souza")).not.toBeInTheDocument();
  });

  test("dia sem consultas mostra o estado vazio", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.click(dayButton(/terça-feira, 2 de fevereiro/));

    expect(screen.getByText("Nenhuma consulta neste dia")).toBeInTheDocument();
  });

  test("consulta às 22:30 de São Paulo fica no dia dela, mesmo sendo o dia seguinte em UTC", async () => {
    // 22:30 de segunda (01/02) em São Paulo = 01:30 UTC de terça = 10:30 de terça em Tóquio.
    // O CI roda este teste com a máquina em UTC e em Asia/Tokyo.
    const api = createStubApi();
    api.listAppointments.mockImplementation(async () => [
      appointment({ id: "noite", patientName: "Paciente da Noite", start: "2027-02-01T22:30" }),
    ]);
    const { user } = renderAgenda(api, "?dia=2027-02-01");

    expect(await screen.findByText("Paciente da Noite")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ações da consulta de Paciente da Noite às 22:30" }),
    ).toBeInTheDocument();
    expect(dayButton(/segunda-feira, 1 de fevereiro, 1 consulta$/)).toBeInTheDocument();
    expect(dayButton(/terça-feira, 2 de fevereiro, 0 consultas$/)).toBeInTheDocument();

    await user.click(dayButton(/terça-feira, 2 de fevereiro/));
    expect(await screen.findByText("Nenhuma consulta neste dia")).toBeInTheDocument();
  });

  test("navega entre as semanas mantendo o dia da semana e volta para hoje", async () => {
    const { api, user } = renderAgenda();
    expect(screen.getByText("1 a 7 de fevereiro de 2027")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Próxima semana" }));

    expect(screen.getByText("8 a 14 de fevereiro de 2027")).toBeInTheDocument();
    expect(api.listAppointments).toHaveBeenLastCalledWith({ weekStart: "2027-02-08" });
    expect(screen.getByRole("heading", { name: "quarta-feira, 10 de fevereiro" })).toBeVisible();
    expect(await screen.findByText("Nenhuma consulta neste dia")).toBeInTheDocument();

    await user.click(dayButton(/segunda-feira, 8 de fevereiro/));
    expect(screen.getByText("Carla Nunes")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Semana anterior" }));
    await user.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("25 a 31 de janeiro de 2027")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hoje" }));
    expect(screen.getByText("1 a 7 de fevereiro de 2027")).toBeInTheDocument();
    expect(dayButton(/quarta-feira, 3 de fevereiro/)).toHaveAttribute("aria-pressed", "true");
  });

  test("o filtro de profissional muda a contagem dos dias e a lista", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.click(screen.getByRole("combobox", { name: "Profissional" }));
    await user.click(screen.getByRole("option", { name: "Dr. Rafael Fictício" }));

    expect(dayButton(/quarta-feira, 3 de fevereiro, 1 consulta$/)).toBeInTheDocument();
    expect(dayButton(/segunda-feira, 1 de fevereiro, 0 consultas$/)).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Natália Lima");
  });

  test("o filtro de status muda a contagem dos dias e a lista", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Canceladas" }));

    expect(dayButton(/quarta-feira, 3 de fevereiro, 1 consulta$/)).toBeInTheDocument();
    expect(dayButton(/segunda-feira, 1 de fevereiro, 0 consultas$/)).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Ana Rocha");
  });

  test("a busca acha o paciente ignorando acento e caixa, sem mudar a contagem dos dias", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.type(screen.getByLabelText("Buscar paciente no dia"), "JOAO");

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("João Souza");
    expect(dayButton(/quarta-feira, 3 de fevereiro, 3 consultas$/)).toBeInTheDocument();
  });

  test("busca sem resultado avisa que não achou ninguém", async () => {
    const { user } = renderAgenda();
    await screen.findByText("João Souza");

    await user.type(screen.getByLabelText("Buscar paciente no dia"), "zzz");

    expect(screen.getByText("Nenhum paciente encontrado para “zzz” neste dia")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  describe("menu de ações (⋯)", () => {
    // Natália: pendente às 10:00 de hoje, e "agora" é 12:00. Já passou do horário.
    const NATALIA_MENU = "Ações da consulta de Natália Lima às 10:00";
    const nataliaItem = () => screen.getByText("Natália Lima").closest("li")!;

    test("mostra as 5 ações, com o motivo das que estão desabilitadas", async () => {
      const { user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));

      const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
      expect(items.map((item) => item.firstChild?.textContent)).toEqual([
        "Confirmar",
        "Remarcar",
        "Cancelar",
        "Marcar como realizada",
        "Marcar como não compareceu",
      ]);
      expect(items[0]).toHaveAttribute("aria-disabled", "true");
      expect(items[0]).toHaveAccessibleDescription("Horário já passou");
      expect(items[3]).not.toHaveAttribute("aria-disabled");
    });

    test("escolher uma ação muda o status na tela e devolve o foco ao ⋯", async () => {
      const { api, user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));

      expect(await within(nataliaItem()).findByText("Realizada")).toBeInTheDocument();
      expect(api.updateStatus).toHaveBeenCalledWith("natalia", "done");
      expect(screen.getByRole("button", { name: NATALIA_MENU })).toHaveFocus();
    });

    test("a mudança aparece na hora, antes de o servidor responder (otimista)", async () => {
      const api = createStubApi();
      const response = deferred<Appointment>();
      api.updateStatus.mockReturnValueOnce(response.promise);
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));

      // O servidor ainda não respondeu, e a tela já mostra o status novo.
      expect(await within(nataliaItem()).findByText("Realizada")).toBeInTheDocument();

      response.resolve({ ...APPOINTMENTS_BY_WEEK["2027-02-01"]![3]!, status: "done" });
      expect(await within(nataliaItem()).findByText("Realizada")).toBeInTheDocument();
      expect(screen.queryByRole("status")).toBeEmptyDOMElement();
    });

    test("se a mudança falhar, a tela volta ao que era e o aviso oferece tentar de novo", async () => {
      const api = createStubApi();
      const response = deferred<Appointment>();
      api.updateStatus.mockReturnValueOnce(response.promise);
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));
      expect(await within(nataliaItem()).findByText("Realizada")).toBeInTheDocument();

      response.reject(new Error("Falha simulada"));

      expect(await within(nataliaItem()).findByText("Aguardando confirmação")).toBeInTheDocument();
      const toast = screen.getByRole("status");
      expect(toast).toHaveTextContent(
        "Não foi possível marcar a consulta de Natália Lima como realizada. A mudança foi desfeita.",
      );

      // A segunda tentativa usa a implementação normal do stub, que dá certo.
      await user.click(within(toast).getByRole("button", { name: "Tentar de novo" }));

      expect(api.updateStatus).toHaveBeenCalledTimes(2);
      expect(api.updateStatus).toHaveBeenLastCalledWith("natalia", "done");
      expect(await within(nataliaItem()).findByText("Realizada")).toBeInTheDocument();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      // O botão clicado sumiu com o aviso: o foco vai para o título do dia, não para o body.
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toHaveFocus();
    });

    test("fechar o aviso de falha não tenta de novo", async () => {
      const api = createStubApi();
      api.updateStatus.mockRejectedValueOnce(new Error("Falha simulada"));
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));
      const toast = screen.getByRole("status");
      await user.click(await within(toast).findByRole("button", { name: "Fechar aviso" }));

      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(api.updateStatus).toHaveBeenCalledOnce();
      expect(within(nataliaItem()).getByText("Aguardando confirmação")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toHaveFocus();
    });

    test("a contagem da faixa de dias também muda na hora", async () => {
      const api = createStubApi();
      const response = deferred<Appointment>();
      api.updateStatus.mockReturnValueOnce(response.promise);
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");
      await user.click(screen.getByRole("combobox", { name: "Status" }));
      await user.click(screen.getByRole("option", { name: "Aguardando confirmação" }));
      expect(dayButton(/quarta-feira, 3 de fevereiro, 1 consulta$/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Cancelar" }));
      await user.click(screen.getByRole("button", { name: "Cancelar consulta" }));

      // Ainda sem resposta do servidor.
      expect(
        await screen.findByRole("button", { name: /quarta-feira, 3 de fevereiro, 0 consultas$/ }),
      ).toBeInTheDocument();
      response.resolve({ ...APPOINTMENTS_BY_WEEK["2027-02-01"]![3]!, status: "cancelled" });
    });

    test("Cancelar pede confirmação; confirmar cancela e devolve o foco ao ⋯", async () => {
      const { api, user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Cancelar" }));

      const dialog = screen.getByRole("alertdialog", {
        name: "Cancelar a consulta de Natália Lima às 10:00?",
      });
      expect(api.updateStatus).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole("button", { name: "Cancelar consulta" }));

      expect(api.updateStatus).toHaveBeenCalledExactlyOnceWith("natalia", "cancelled");
      expect(await within(nataliaItem()).findByText("Cancelada")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: NATALIA_MENU })).toHaveFocus();
    });

    test("Voltar na confirmação não cancela e devolve o foco ao ⋯", async () => {
      const { api, user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Cancelar" }));
      await user.click(screen.getByRole("button", { name: "Voltar" }));

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(api.updateStatus).not.toHaveBeenCalled();
      expect(within(nataliaItem()).getByText("Aguardando confirmação")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: NATALIA_MENU })).toHaveFocus();
    });

    test("cancelar com o filtro de pendentes tira a consulta da lista e o foco vai para o título do dia", async () => {
      const { user } = renderAgenda();
      await screen.findByText("Natália Lima");
      await user.click(screen.getByRole("combobox", { name: "Status" }));
      await user.click(screen.getByRole("option", { name: "Aguardando confirmação" }));

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Cancelar" }));
      await user.click(screen.getByRole("button", { name: "Cancelar consulta" }));

      expect(await screen.findByText("Nenhuma consulta neste dia")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toHaveFocus();
      expect(
        screen.getByText(
          "Consulta de Natália Lima cancelada. A consulta saiu da lista por causa do filtro de status.",
        ),
      ).toBeInTheDocument();
    });

    test("com o filtro de status, a ação direta tira a consulta da lista, avisa e põe o foco no título do dia", async () => {
      const { user } = renderAgenda();
      await screen.findByText("Natália Lima");
      await user.click(screen.getByRole("combobox", { name: "Status" }));
      await user.click(screen.getByRole("option", { name: "Aguardando confirmação" }));

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));

      expect(await screen.findByText("Nenhuma consulta neste dia")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Consulta de Natália Lima marcada como realizada. A consulta saiu da lista por causa do filtro de status.",
        ),
      ).toBeInTheDocument();
      // O menu devolve o foco ao ⋯, mas o ⋯ some junto com a consulta: o foco cairia no body.
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toHaveFocus();
    });

    test("com o filtro de status, se a mudança falhar, a consulta volta e o aviso de que ela saiu some", async () => {
      const api = createStubApi();
      const response = deferred<Appointment>();
      api.updateStatus.mockReturnValueOnce(response.promise);
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");
      await user.click(screen.getByRole("combobox", { name: "Status" }));
      await user.click(screen.getByRole("option", { name: "Aguardando confirmação" }));
      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Marcar como realizada" }));
      expect(await screen.findByText(/saiu da lista por causa do filtro/)).toBeInTheDocument();

      response.reject(new Error("Falha simulada"));

      expect(await screen.findByText("Natália Lima")).toBeInTheDocument();
      expect(screen.queryByText(/saiu da lista por causa do filtro/)).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Não foi possível marcar a consulta de Natália Lima como realizada.",
      );
    });

    test("Remarcar abre o modal; salvar muda o horário na lista e devolve o foco ao ⋯", async () => {
      const { api, user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Remarcar" }));

      const dialog = screen.getByRole("dialog", { name: "Remarcar consulta de Natália Lima" });
      const timeField = within(dialog).getByLabelText("Novo horário");
      await user.clear(timeField);
      await user.type(timeField, "16:00");
      await user.click(within(dialog).getByRole("button", { name: "Remarcar" }));

      // 16:00 em São Paulo = 19:00 UTC.
      expect(api.reschedule).toHaveBeenCalledWith("natalia", "2027-02-03T19:00:00.000Z");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      // A lista continua em ordem de horário: Natália agora vem depois da Ana (14:00).
      const items = screen.getAllByRole("listitem");
      expect(items[2]).toHaveTextContent(/16:00.*Natália Lima/);
      expect(
        screen.getByRole("button", { name: "Ações da consulta de Natália Lima às 16:00" }),
      ).toHaveFocus();
    });

    test("remarcar para outro dia: a consulta sai da lista, aparece o aviso e o foco vai para o título do dia", async () => {
      const { user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Remarcar" }));
      const dialog = screen.getByRole("dialog");
      await user.clear(within(dialog).getByLabelText("Nova data"));
      await user.type(within(dialog).getByLabelText("Nova data"), "2027-02-04");
      await user.click(within(dialog).getByRole("button", { name: "Remarcar" }));

      expect(
        await screen.findByText(
          "Consulta de Natália Lima remarcada para quinta-feira, 4 de fevereiro, às 10:00.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("Natália Lima")).not.toBeInTheDocument();
      expect(dayButton(/quarta-feira, 3 de fevereiro, 2 consultas$/)).toBeInTheDocument();
      expect(dayButton(/quinta-feira, 4 de fevereiro, 1 consulta$/)).toBeInTheDocument();
      // O ⋯ da Natália saiu da lista junto com ela; o foco não pode se perder no body.
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toHaveFocus();
    });

    test("se a remarcação for recusada, o modal continua aberto com o motivo", async () => {
      const api = createStubApi();
      api.reschedule.mockRejectedValueOnce(new Error("horário já ocupado"));
      const { user } = renderAgenda(api);
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Remarcar" }));
      const dialog = screen.getByRole("dialog");
      await user.clear(within(dialog).getByLabelText("Novo horário"));
      await user.type(within(dialog).getByLabelText("Novo horário"), "16:00");
      await user.click(within(dialog).getByRole("button", { name: "Remarcar" }));

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Não foi possível remarcar: horário já ocupado",
      );
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    test("fechar o modal sem salvar não muda nada e devolve o foco ao ⋯", async () => {
      const { api, user } = renderAgenda();
      await screen.findByText("Natália Lima");

      await user.click(screen.getByRole("button", { name: NATALIA_MENU }));
      await user.click(screen.getByRole("menuitem", { name: "Remarcar" }));
      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(api.reschedule).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: NATALIA_MENU })).toHaveFocus();
    });
  });

  describe("estado na URL", () => {
    test("abre no dia, nos filtros e na busca que estão na URL", async () => {
      renderAgenda(createStubApi(), "?dia=2027-02-01&status=done&busca=bru");

      expect(
        await screen.findByRole("heading", { name: "segunda-feira, 1 de fevereiro" }),
      ).toBeVisible();
      expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent("Realizadas");
      expect(screen.getByLabelText("Buscar paciente no dia")).toHaveValue("bru");
      const items = await screen.findAllByRole("listitem");
      expect(items).toHaveLength(1);
      expect(items[0]).toHaveTextContent("Bruno Dias");
    });

    test("escolher dia, filtros e busca grava na URL; hoje e Todos saem dela", async () => {
      const { user, lastUrlUpdate } = renderAgenda();
      await screen.findByText("João Souza");

      await user.click(dayButton(/segunda-feira, 1 de fevereiro/));
      await waitFor(() => expect(lastUrlUpdate().queryString).toBe("?dia=2027-02-01"));
      // Trocar de dia ou de filtro cria uma entrada no histórico: o "voltar" do navegador desfaz.
      expect(lastUrlUpdate().options.history).toBe("push");

      await user.click(screen.getByRole("combobox", { name: "Profissional" }));
      await user.click(screen.getByRole("option", { name: "Dr. Rafael Fictício" }));
      await waitFor(() =>
        expect(lastUrlUpdate().searchParams.get("profissional")).toBe("prof-rafael"),
      );

      await user.type(screen.getByLabelText("Buscar paciente no dia"), "ana");
      await waitFor(() => expect(lastUrlUpdate().searchParams.get("busca")).toBe("ana"));
      // Cada letra digitada não vira uma entrada no histórico.
      expect(lastUrlUpdate().options.history).toBe("replace");

      await user.click(screen.getByRole("button", { name: "Hoje" }));
      await waitFor(() => expect(lastUrlUpdate().searchParams.has("dia")).toBe(false));

      await user.click(screen.getByRole("combobox", { name: "Profissional" }));
      await user.click(screen.getByRole("option", { name: "Todos" }));
      await waitFor(() => expect(lastUrlUpdate().searchParams.has("profissional")).toBe(false));
    });

    test("valores inválidos na URL são ignorados", async () => {
      renderAgenda(createStubApi(), "?dia=2027-02-31&status=foo&profissional=prof-inexistente");

      const items = await screen.findAllByRole("listitem");
      expect(items).toHaveLength(3);
      expect(screen.getByRole("heading", { name: "quarta-feira, 3 de fevereiro" })).toBeVisible();
      expect(screen.getByRole("combobox", { name: "Profissional" })).toHaveTextContent("Todos");
      expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent("Todos");
    });
  });

  test("se a agenda não carregar, mostra o erro e tenta de novo", async () => {
    const api = createStubApi();
    api.listAppointments.mockRejectedValueOnce(new Error("Falha simulada"));
    const { user } = renderAgenda(api);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível carregar a agenda");

    await user.click(within(alert).getByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByText("João Souza")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
