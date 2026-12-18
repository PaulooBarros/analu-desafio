import type { AppointmentStatus } from "@analu/shared";
import { STATUS_LABEL } from "../labels";

// Uma cor por status, com o texto sempre escrito: a cor ajuda, mas não é a única pista
// (quem não distingue cores lê o nome do status).
const STATUS_STYLE: Record<AppointmentStatus, string> = {
  pending: "bg-amber-50 text-amber-900 ring-amber-600/30",
  confirmed: "bg-sky-50 text-sky-900 ring-sky-600/30",
  done: "bg-emerald-50 text-emerald-900 ring-emerald-600/30",
  cancelled: "bg-slate-100 text-slate-700 ring-slate-500/30",
  no_show: "bg-rose-50 text-rose-900 ring-rose-600/30",
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
