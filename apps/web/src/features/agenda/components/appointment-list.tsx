import type { Appointment } from "@analu/shared";
import { MoreHorizontal } from "lucide-react";
import { CLINIC_TIMEZONE } from "@/lib/clinic";
import { formatTime } from "../format";
import { StatusBadge } from "./status-badge";

interface AppointmentListProps {
  appointments: Appointment[];
  /** Nome por id, para mostrar profissional e serviço sem procurar na lista a cada linha. */
  professionalNames: Map<string, string>;
  serviceNames: Map<string, string>;
}

export function AppointmentList({
  appointments,
  professionalNames,
  serviceNames,
}: AppointmentListProps) {
  return (
    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {appointments.map((appointment) => (
        <AppointmentItem
          key={appointment.id}
          appointment={appointment}
          professionalName={professionalNames.get(appointment.professionalId) ?? "Profissional"}
          serviceName={serviceNames.get(appointment.serviceId) ?? "Serviço"}
        />
      ))}
    </ul>
  );
}

interface AppointmentItemProps {
  appointment: Appointment;
  professionalName: string;
  serviceName: string;
}

function AppointmentItem({ appointment, professionalName, serviceName }: AppointmentItemProps) {
  const startTime = formatTime(appointment.startsAt, CLINIC_TIMEZONE);
  const endTime = formatTime(appointment.endsAt, CLINIC_TIMEZONE);
  const isCancelled = appointment.status === "cancelled";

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
        <div className="min-w-0">
          <p
            className={`truncate font-medium ${isCancelled ? "text-slate-500 line-through" : "text-slate-900"}`}
          >
            {appointment.patientName}
          </p>
          <p className="truncate text-sm text-slate-600">
            {serviceName} <span aria-hidden>·</span> {professionalName}
          </p>
        </div>
        <div>
          <StatusBadge status={appointment.status} />
        </div>
      </div>

      {/* Placeholder: o menu de ações (feito do zero) chega na etapa F4. */}
      <button
        type="button"
        disabled
        aria-label={`Ações da consulta de ${appointment.patientName} às ${startTime}`}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-400"
      >
        <MoreHorizontal aria-hidden className="size-5" />
      </button>
    </li>
  );
}
