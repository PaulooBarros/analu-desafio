import {
  formatAppointmentCount,
  formatDayName,
  formatDayOfMonth,
  formatWeekdayShort,
} from "../format";

interface DayStripProps {
  days: string[];
  /** Consultas por dia, já filtradas. undefined enquanto a semana carrega. */
  counts: Record<string, number> | undefined;
  selectedDay: string;
  today: string;
  onSelect: (day: string) => void;
}

export function DayStrip({ days, counts, selectedDay, today, onSelect }: DayStripProps) {
  return (
    <div role="group" aria-label="Dias da semana" className="grid grid-cols-7 gap-1 sm:gap-2">
      {days.map((day) => {
        const isSelected = day === selectedDay;
        const isToday = day === today;
        const count = counts?.[day];
        // O visual é abreviado ("qua 3"); o leitor de tela ouve o dia completo e a contagem.
        const label =
          count === undefined
            ? formatDayName(day)
            : `${formatDayName(day)}, ${formatAppointmentCount(count)}`;

        return (
          <button
            key={day}
            type="button"
            aria-label={label}
            aria-pressed={isSelected}
            aria-current={isToday ? "date" : undefined}
            onClick={() => onSelect(day)}
            // As mesmas variáveis decidem o ARIA e o visual: o que se vê e o que o leitor de
            // tela anuncia não têm como ficar diferentes.
            className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-2 sm:py-3 ${dayStyle(isSelected, isToday)}`}
          >
            <span className="text-xs font-medium uppercase">{formatWeekdayShort(day)}</span>
            <span className="text-xl font-semibold tabular-nums">{formatDayOfMonth(day)}</span>
            <span className="text-xs tabular-nums">
              {count === undefined ? (
                "–"
              ) : (
                <>
                  <span className="sm:hidden">{count}</span>
                  <span className="hidden sm:inline">{formatAppointmentCount(count)}</span>
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Selecionado vence hoje (o selo "Hoje" ao lado do título continua avisando). */
function dayStyle(isSelected: boolean, isToday: boolean): string {
  if (isSelected) return "border-teal-700 bg-teal-700 text-white";
  if (isToday) return "border-teal-600 bg-white text-teal-800 hover:border-teal-800";
  return "border-slate-200 bg-white text-slate-700 hover:border-slate-400";
}
