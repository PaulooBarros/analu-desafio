import { useEffect, useId, useRef } from "react";
import { scrollLeftToReveal } from "../day-strip-scroll";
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

/** Espaço do anel de foco (2 px de contorno + 2 px de afastamento), para a rolagem não cortá-lo. */
const FOCUS_RING_SPACE = 4;

export function DayStrip({ days, counts, selectedDay, today, onSelect }: DayStripProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const descriptionIdPrefix = useId();

  // No celular a faixa rola de lado: o dia selecionado (escolhido aqui, pela semana ou pela URL)
  // sempre aparece inteiro. Só a faixa rola; a página fica parada.
  useEffect(() => {
    const strip = stripRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !selected) return;
    strip.scrollLeft = scrollLeftToReveal(
      { start: selected.offsetLeft, size: selected.offsetWidth },
      { start: strip.scrollLeft, size: strip.clientWidth },
      FOCUS_RING_SPACE,
    );
  }, [selectedDay]);

  return (
    // Celular: uma fileira que rola de lado, parando em cada dia (snap), com dias de 48 px ou
    // mais. A partir de 640 px (sm): a grade de 7 colunas, sem rolagem. O p-1/-m-1 dá espaço ao
    // anel de foco dentro da área que rola (senão ele seria cortado) sem tirar a faixa do lugar.
    <div
      ref={stripRef}
      role="group"
      aria-label="Dias da semana"
      className="relative -m-1 flex snap-x snap-mandatory scroll-px-1 gap-1.5 overflow-x-auto p-1 sm:m-0 sm:grid sm:grid-cols-7 sm:gap-2 sm:overflow-visible sm:p-0"
    >
      {days.map((day) => {
        const isSelected = day === selectedDay;
        const isToday = day === today;
        const count = counts?.[day];
        const weekday = formatWeekdayShort(day);
        const dayOfMonth = formatDayOfMonth(day);
        // O nome é o que está escrito no botão, na mesma ordem ("qua 3, 3 consultas"): quem usa
        // comando de voz fala o que vê (WCAG 2.5.3). A data por extenso vai na descrição, que o
        // leitor de tela lê logo depois do nome.
        const label =
          count === undefined
            ? `${weekday} ${dayOfMonth}`
            : `${weekday} ${dayOfMonth}, ${formatAppointmentCount(count)}`;
        const descriptionId = `${descriptionIdPrefix}-${day}`;

        return (
          <button
            key={day}
            type="button"
            aria-label={label}
            aria-describedby={descriptionId}
            aria-pressed={isSelected}
            aria-current={isToday ? "date" : undefined}
            onClick={() => onSelect(day)}
            // As mesmas variáveis decidem o ARIA e o visual: o que se vê e o que o leitor de
            // tela anuncia não têm como ficar diferentes.
            className={`flex min-w-12 flex-1 shrink-0 snap-start flex-col items-center gap-0.5 rounded-lg border px-1 py-2 sm:min-w-0 sm:py-3 ${dayStyle(isSelected, isToday)}`}
          >
            {/* Os {" "} separam as palavras no texto do botão ("qua 3 3 consultas", e não
                "qua33 consultas"); no layout em coluna (flex) eles não aparecem. */}
            <span className="text-xs font-medium uppercase">{weekday}</span>{" "}
            <span className="text-xl font-semibold tabular-nums">{dayOfMonth}</span>{" "}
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
            <span id={descriptionId} hidden>
              {formatDayName(day)}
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
