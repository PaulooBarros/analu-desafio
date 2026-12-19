import { RotateCcw, X } from "lucide-react";

interface FailureToastProps {
  /** Texto do aviso, ou null quando não há falha para mostrar. */
  message: string | null;
  onRetry: () => void;
  onDismiss: () => void;
}

/**
 * Aviso de falha no canto de baixo da tela.
 *
 * A região com role="status" fica sempre na página, mesmo vazia: quando o aviso aparece dentro
 * dela, o leitor de tela o anuncia sem tirar o foco do que a pessoa estava fazendo. O aviso não
 * some sozinho: tem botões, e quem usa teclado ou leitor de tela precisa de tempo para chegar.
 */
export function FailureToast({ message, onRetry, onDismiss }: FailureToastProps) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-4"
    >
      {message && (
        // Celular: o texto em cima e os botões embaixo, à direita. A partir de sm: tudo numa linha.
        <div className="pointer-events-auto flex w-full max-w-md flex-col gap-1 rounded-lg border border-rose-200 bg-white p-3 shadow-lg sm:flex-row sm:items-start sm:gap-3">
          <p className="text-sm text-slate-800 sm:flex-1 sm:py-3">{message}</p>
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-teal-800 hover:bg-teal-50 active:bg-teal-100"
            >
              <RotateCcw aria-hidden className="size-4" />
              Tentar de novo
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar aviso"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 active:bg-slate-200"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
