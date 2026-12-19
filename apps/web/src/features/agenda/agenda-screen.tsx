"use client";

// Tela da agenda: guarda o estado (dia, filtros, busca), busca os dados e monta as partes.
// As contas ficam nas funções puras (week, filters, format); aqui só as chamamos.
import type { Appointment, MenuActionId } from "@analu/shared";
import { useId, useRef, useState } from "react";
import { CLINIC_TIMEZONE } from "@/lib/clinic";
import type { Now } from "@/lib/clock";
import type { StatusChange } from "@/lib/fake-api";
import { EmptyState, ErrorState, LoadingState } from "./components/agenda-states";
import { AppointmentList } from "./components/appointment-list";
import { CancelDialog } from "./components/cancel-dialog";
import { FailureToast } from "./components/failure-toast";
import { DayStrip } from "./components/day-strip";
import { FilterBar } from "./components/filter-bar";
import { RescheduleDialog } from "./components/reschedule-dialog";
import { SearchField } from "./components/search-field";
import { WeekNavigation } from "./components/week-navigation";
import {
  appointmentsOnDay,
  countByDay,
  filterAppointments,
  searchByPatient,
  type AgendaFilters,
} from "./filters";
import { formatDayName, formatTime } from "./format";
import { statusChangeFailure, statusChangeLeftList } from "./labels";
import { useAgendaData, type AgendaApi, type AgendaData } from "./use-agenda-data";
import { useAgendaUrlState } from "./use-agenda-url-state";
import {
  STATUS_FOR_ACTION,
  useReschedule,
  useUpdateStatus,
  type StatusChangeRequest,
} from "./use-appointment-mutations";
import { addWeeks, daysOfWeek, localDateOf, mondayOf } from "./week";

export interface AgendaScreenProps {
  api: AgendaApi;
  now: Now;
}

export function AgendaScreen({ api, now }: AgendaScreenProps) {
  // O relógio é lido uma vez por render: "hoje" e as regras do menu ⋯ usam o mesmo instante.
  const nowInstant = now();
  const today = localDateOf(nowInstant, CLINIC_TIMEZONE);
  // Dia, filtros e busca moram na URL. O dia selecionado define a semana mostrada: um estado só,
  // então dia e semana nunca ficam desencontrados.
  const {
    selectedDay,
    filters: urlFilters,
    query,
    setSelectedDay,
    setFilters,
    setQuery,
  } = useAgendaUrlState(today);
  // Consulta com o modal de remarcar aberto, ou null.
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  // Consulta com a confirmação de cancelar aberta, ou null.
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  // Aviso de sucesso da última remarcação. Fica até a próxima ação.
  const [notice, setNotice] = useState<string | null>(null);
  // Mudança de status que falhou (e foi desfeita), para o aviso com "Tentar de novo".
  const [failedChange, setFailedChange] = useState<StatusChangeRequest | null>(null);
  const dayTitleId = useId();
  // Recebe o foco quando a consulta sai da lista e o ⋯ dela some junto: remarcada para outro dia,
  // ou com o status mudado enquanto um filtro de status está ligado.
  const dayTitleRef = useRef<HTMLHeadingElement>(null);

  const weekStart = mondayOf(selectedDay);
  const days = daysOfWeek(weekStart);
  const data = useAgendaData(api, weekStart);
  // Um link com um profissional que não existe (mais) mostra todos, em vez de uma agenda vazia.
  // Enquanto a lista de profissionais carrega, ainda não dá para saber: vale o que está na URL.
  const isUnknownProfessional =
    data.professionals.length > 0 &&
    !data.professionals.some((professional) => professional.id === urlFilters.professionalId);
  const filters: AgendaFilters = isUnknownProfessional
    ? { ...urlFilters, professionalId: "all" }
    : urlFilters;
  const updateStatus = useUpdateStatus(api, (failed) => {
    setFailedChange(failed);
    setNotice(null); // o aviso de que a consulta saiu da lista não vale mais: ela voltou
  });
  const reschedule = useReschedule(api);
  // Com um filtro de status ligado, toda mudança de status tira a consulta da lista.
  const statusFilterOn = filters.status !== "all";

  function changeStatus(appointment: Appointment, status: StatusChange) {
    updateStatus.mutate({ appointment, status });
    // A tela mostra a mudança na hora (otimista); o aviso acompanha. Se der erro, sai junto.
    if (statusFilterOn) setNotice(statusChangeLeftList(appointment.patientName, status));
  }

  // Os botões do aviso somem com ele; o foco vai para o título do dia em vez de se perder no body.
  function closeFailureToast() {
    setFailedChange(null);
    dayTitleRef.current?.focus();
  }

  function handleAction(appointment: Appointment, actionId: MenuActionId) {
    setNotice(null);
    setFailedChange(null);
    if (actionId === "reschedule") {
      reschedule.reset(); // o modal abre sem o erro de uma tentativa anterior
      setRescheduling(appointment);
      return;
    }
    if (actionId === "cancel") {
      setCancelling(appointment); // cancelar não se desfaz: pede confirmação antes
      return;
    }
    changeStatus(appointment, STATUS_FOR_ACTION[actionId]);
    // O menu já devolveu o foco ao ⋯. Com o filtro de status, o ⋯ some junto com a consulta e o
    // foco cairia no body; ele vai para o título do dia, perto do aviso.
    if (statusFilterOn) dayTitleRef.current?.focus();
  }

  // Profissional e status valem para a faixa de dias e para a lista; a busca, só para a lista.
  const filtered = data.status === "ready" ? filterAppointments(data.appointments, filters) : [];
  const counts = data.status === "ready" ? countByDay(filtered, days, CLINIC_TIMEZONE) : undefined;
  const dayAppointments = searchByPatient(
    appointmentsOnDay(filtered, selectedDay, CLINIC_TIMEZONE),
    query,
  );

  return (
    // Com o aviso de falha aberto (fixo no pé da tela), a página ganha espaço embaixo: senão ele
    // cobriria a última consulta, inclusive o ⋯ dela quando recebe o foco pelo teclado.
    <main
      className={`mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 ${failedChange ? "pb-40 sm:pb-28" : ""}`}
    >
      <WeekNavigation
        weekStart={weekStart}
        // Trocar de semana mantém o dia da semana (quarta → quarta), como em outras agendas.
        onPrevious={() => setSelectedDay(addWeeks(selectedDay, -1))}
        onToday={() => setSelectedDay(localDateOf(now(), CLINIC_TIMEZONE))}
        onNext={() => setSelectedDay(addWeeks(selectedDay, 1))}
      />

      <FilterBar professionals={data.professionals} filters={filters} onChange={setFilters} />

      <DayStrip
        days={days}
        counts={counts}
        selectedDay={selectedDay}
        today={today}
        onSelect={setSelectedDay}
      />

      <section aria-labelledby={dayTitleId} className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-2">
            {/* first-letter:uppercase só muda o visual ("Quarta-feira"); o texto segue igual. */}
            <h2
              ref={dayTitleRef}
              id={dayTitleId}
              tabIndex={-1}
              className="text-lg font-semibold first-letter:uppercase"
            >
              {formatDayName(selectedDay)}
            </h2>
            {selectedDay === today && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
                Hoje
              </span>
            )}
          </div>
          <div className="sm:w-72">
            <SearchField value={query} onChange={setQuery} />
          </div>
        </div>

        <div>
          {/* Região "viva" sempre na página: quando o aviso aparece dentro dela, o leitor de tela
              o anuncia. Sem gap no pai, a região vazia não ocupa espaço. */}
          <div aria-live="polite">
            {notice && (
              <p className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">
                {notice}
              </p>
            )}
          </div>
          <DayContent
            data={data}
            appointments={dayAppointments}
            query={query}
            now={nowInstant}
            onAction={handleAction}
          />
        </div>
      </section>

      {rescheduling && (
        <RescheduleDialog
          appointment={rescheduling}
          now={nowInstant}
          pending={reschedule.isPending}
          error={reschedule.isError ? reschedule.error.message : null}
          onSubmit={(startsAt) =>
            reschedule.mutate(
              { appointment: rescheduling, startsAt },
              // Só fecha quando o servidor aceita; se ele recusar, o motivo aparece no modal.
              {
                onSuccess: (updated) => {
                  setRescheduling(null);
                  setNotice(
                    `Consulta de ${updated.patientName} remarcada para ` +
                      `${formatDayName(localDateOf(updated.startsAt, CLINIC_TIMEZONE))}, ` +
                      `às ${formatTime(updated.startsAt, CLINIC_TIMEZONE)}.`,
                  );
                },
              },
            )
          }
          onClose={() => setRescheduling(null)}
          fallbackFocusRef={dayTitleRef}
        />
      )}

      <FailureToast
        message={
          failedChange &&
          statusChangeFailure(failedChange.appointment.patientName, failedChange.status)
        }
        onRetry={() => {
          if (failedChange) changeStatus(failedChange.appointment, failedChange.status);
          closeFailureToast();
        }}
        onDismiss={closeFailureToast}
      />

      {cancelling && (
        <CancelDialog
          appointment={cancelling}
          onConfirm={() => {
            // O foco fica com o modal: ao fechar, ele volta ao ⋯ ou, se o ⋯ sumiu, ao título.
            changeStatus(cancelling, "cancelled");
            setCancelling(null);
          }}
          onClose={() => setCancelling(null)}
          fallbackFocusRef={dayTitleRef}
        />
      )}
    </main>
  );
}

interface DayContentProps {
  data: AgendaData;
  appointments: Appointment[];
  query: string;
  now: string;
  onAction: (appointment: Appointment, actionId: MenuActionId) => void;
}

/** O que aparece embaixo do título do dia, conforme o estado dos dados. */
function DayContent({ data, appointments, query, now, onAction }: DayContentProps) {
  if (data.status === "loading") return <LoadingState />;
  if (data.status === "error") return <ErrorState onRetry={data.retry} />;
  if (appointments.length === 0) return <EmptyState query={query} />;

  return (
    <AppointmentList
      appointments={appointments}
      professionalNames={new Map(data.professionals.map((p) => [p.id, p.name]))}
      serviceNames={new Map(data.services.map((s) => [s.id, s.name]))}
      now={now}
      onAction={onAction}
    />
  );
}
