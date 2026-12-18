import { Select } from "@/components/select/select";
import type { ProfessionalSummary } from "@/lib/fake-api";
import type { AgendaFilters } from "../filters";
import { STATUS_FILTER_OPTIONS } from "../labels";

interface FilterBarProps {
  professionals: ProfessionalSummary[];
  filters: AgendaFilters;
  onChange: (filters: AgendaFilters) => void;
}

/** Filtros de profissional e status, com o Select feito do zero (padrão do W3C). */
export function FilterBar({ professionals, filters, onChange }: FilterBarProps) {
  const professionalOptions = [
    { value: "all", label: "Todos" },
    ...professionals.map((professional) => ({ value: professional.id, label: professional.name })),
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select
        label="Profissional"
        value={filters.professionalId}
        options={professionalOptions}
        onChange={(professionalId) => onChange({ ...filters, professionalId })}
      />
      <Select
        label="Status"
        value={filters.status}
        options={STATUS_FILTER_OPTIONS}
        onChange={(status) => onChange({ ...filters, status })}
      />
    </div>
  );
}
