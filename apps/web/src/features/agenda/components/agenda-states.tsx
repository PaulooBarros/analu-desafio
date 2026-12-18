// Estados da lista de consultas: carregando, vazio e erro.
import { CalendarX2, TriangleAlert } from "lucide-react";
import { secondaryButton } from "./styles";

/** Esqueleto no formato da lista. O leitor de tela ouve só "Carregando consultas…". */
export function LoadingState() {
  return (
    <div role="status">
      <span className="sr-only">Carregando consultas…</span>
      <ul
        aria-hidden
        className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white"
      >
        {[0, 1, 2].map((row) => (
          <li key={row} className="flex items-center gap-4 px-4 py-4">
            <div className="h-4 w-12 rounded bg-slate-200 motion-safe:animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-slate-200 motion-safe:animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-slate-100 motion-safe:animate-pulse" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyState({ query }: { query: string }) {
  const search = query.trim();

  return (
    <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
      <CalendarX2 aria-hidden className="mx-auto size-8 text-slate-400" />
      <p className="mt-3 font-medium text-slate-900">
        {search === ""
          ? "Nenhuma consulta neste dia"
          : `Nenhum paciente encontrado para “${search}” neste dia`}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {search === ""
          ? "Escolha outro dia ou mude os filtros."
          : "Confira o nome digitado ou limpe a busca."}
      </p>
    </div>
  );
}

/** role="alert": o leitor de tela anuncia o erro assim que ele aparece. */
export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6">
      <div className="flex items-start gap-3">
        <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-rose-700" />
        <div>
          <p className="font-medium text-rose-900">Não foi possível carregar a agenda.</p>
          <p className="mt-1 text-sm text-rose-800">
            Pode ser uma falha passageira de conexão. Tente de novo.
          </p>
          <button type="button" onClick={onRetry} className={`${secondaryButton} mt-4`}>
            Tentar de novo
          </button>
        </div>
      </div>
    </div>
  );
}
