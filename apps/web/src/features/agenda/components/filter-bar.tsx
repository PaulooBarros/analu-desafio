import { useId } from "react";
import type { ProfessionalSummary } from "@/lib/fake-api";
import type { AgendaFilters } from "../filters";
import { STATUS_FILTER_OPTIONS, isStatusFilter } from "../labels";
import { fieldControl, fieldLabel } from "./styles";

interface FilterBarProps {
  professionals: ProfessionalSummary[];
  filters: AgendaFilters;
  onChange: (filters: AgendaFilters) => void;
}

/** Filtros de profissional e status: <select> nativo (o enunciado permite), já acessível. */
export function FilterBar({ professionals, filters, onChange }: FilterBarProps) {
  const professionalId = useId();
  const statusId = useId();

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <label htmlFor={professionalId} className={fieldLabel}>
          Profissional
        </label>
        <select
          id={professionalId}
          value={filters.professionalId}
          onChange={(event) => onChange({ ...filters, professionalId: event.target.value })}
          className={fieldControl}
        >
          <option value="all">Todos</option>
          {professionals.map((professional) => (
            <option key={professional.id} value={professional.id}>
              {professional.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={statusId} className={fieldLabel}>
          Status
        </label>
        <select
          id={statusId}
          value={filters.status}
          onChange={(event) => {
            const status = event.target.value;
            if (isStatusFilter(status)) onChange({ ...filters, status });
          }}
          className={fieldControl}
        >
          {STATUS_FILTER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
