import { getMenuActions, type Appointment, type MenuActionId } from "@analu/shared";
import { MenuButton } from "@/components/menu-button/menu-button";
import { CLINIC_TIMEZONE } from "@/lib/clinic";
import { formatTime } from "../format";
import { StatusBadge } from "./status-badge";

interface AppointmentListProps {
  appointments: Appointment[];
  /** Nome por id, para mostrar profissional e serviço sem procurar na lista a cada linha. */
  professionalNames: Map<string, string>;
  serviceNames: Map<string, string>;
  /** O "agora" (instante ISO), para as regras do menu ⋯ saberem se o horário já passou. */
  now: string;
  onAction: (appointment: Appointment, actionId: MenuActionId) => void;
}

export function AppointmentList({
  appointments,
  professionalNames,
  serviceNames,
  now,
  onAction,
}: AppointmentListProps) {
  return (
    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {appointments.map((appointment) => (
        <AppointmentItem
          key={appointment.id}
          appointment={appointment}
          professionalName={professionalNames.get(appointment.professionalId) ?? "Profissional"}
          serviceName={serviceNames.get(appointment.serviceId) ?? "Serviço"}
          now={now}
          onAction={onAction}
        />
      ))}
    </ul>
  );
}

interface AppointmentItemProps {
  appointment: Appointment;
  professionalName: string;
  serviceName: string;
  now: string;
  onAction: (appointment: Appointment, actionId: MenuActionId) => void;
}

function AppointmentItem({
  appointment,
  professionalName,
  serviceName,
  now,
  onAction,
}: AppointmentItemProps) {
  const startTime = formatTime(appointment.startsAt, CLINIC_TIMEZONE);
  const endTime = formatTime(appointment.endsAt, CLINIC_TIMEZONE);
  const isCancelled = appointment.status === "cancelled";
  // As regras ficam na função pura do shared; aqui só marcamos Cancelar em vermelho,
  // por ser a ação que não se desfaz.
  const actions = getMenuActions(appointment, now).map((action) =>
    action.id === "cancel" ? { ...action, danger: true } : action,
  );

  return (
    <li className="flex items-start gap-3 px-3 py-3 sm:items-center sm:gap-4 sm:px-4">
      <div className="w-12 shrink-0 tabular-nums">
        <time dateTime={appointment.startsAt} className="block font-semibold text-slate-900">
          {startTime}
        </time>
        <time dateTime={appointment.endsAt} className="block text-xs text-slate-600">
          {endTime}
        </time>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {/* No celular, nome e serviço quebram linha em vez de cortar com "…": a tela é estreita, e o
            nome do profissional sumiria. A partir de sm, cabe numa linha só. */}
        <div className="min-w-0">
          <p
            className={`break-words font-medium sm:truncate ${isCancelled ? "text-slate-500 line-through" : "text-slate-900"}`}
          >
            {appointment.patientName}
          </p>
          <p className="text-sm text-slate-600 sm:truncate">
            {serviceName} <span aria-hidden>·</span> {professionalName}
          </p>
        </div>
        <div>
          <StatusBadge status={appointment.status} />
        </div>
      </div>

      <MenuButton
        label={`Ações da consulta de ${appointment.patientName} às ${startTime}`}
        items={actions}
        onSelect={(actionId) => onAction(appointment, actionId)}
      />
    </li>
  );
}
