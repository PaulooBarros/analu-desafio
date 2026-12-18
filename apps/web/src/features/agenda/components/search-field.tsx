import { Search } from "lucide-react";
import { useId } from "react";
import { fieldControl, fieldLabel } from "./styles";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function SearchField({ value, onChange }: SearchFieldProps) {
  const id = useId();

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={fieldLabel}>
        Buscar paciente no dia
      </label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500"
        />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Nome do paciente"
          autoComplete="off"
          className={`${fieldControl} pl-9`}
        />
      </div>
    </div>
  );
}
