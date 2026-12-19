import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatWeekRange } from "../format";
import { secondaryButton } from "./styles";

interface WeekNavigationProps {
  weekStart: string;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
}

export function WeekNavigation({ weekStart, onPrevious, onToday, onNext }: WeekNavigationProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-sm font-semibold tracking-wider text-teal-700 uppercase">Agenda</h1>
        {/* aria-live: quem usa leitor de tela ouve a semana nova ao navegar. */}
        <p aria-live="polite" className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
          {formatWeekRange(weekStart)}
        </p>
        <p className="mt-1 text-sm text-slate-600">Horários no fuso da clínica (São Paulo)</p>
      </div>

      <div className="flex items-center gap-2">
        {/* Só ícone: o nome do botão vem do aria-label (e o title mostra a dica no mouse). */}
        <button
          type="button"
          onClick={onPrevious}
          aria-label="Semana anterior"
          title="Semana anterior"
          className={`${secondaryButton} w-11 px-0 sm:w-10`}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <button type="button" onClick={onToday} className={secondaryButton}>
          Hoje
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Próxima semana"
          title="Próxima semana"
          className={`${secondaryButton} w-11 px-0 sm:w-10`}
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
    </header>
  );
}
