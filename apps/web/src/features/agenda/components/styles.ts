// Classes do Tailwind usadas em mais de um componente, num lugar só.
// Botões e campos têm 44 px de altura no celular (alvo de toque mínimo) e 40 px a partir de sm.

/** Ação principal de um formulário. Branco no teal-700 passa do mínimo de 4,5:1 para texto. */
export const primaryButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 active:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10";

/** Ação que não se desfaz (cancelar consulta). Branco no rose-700 também passa de 4,5:1. */
export const dangerButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 active:bg-rose-900 sm:h-10";

export const secondaryButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 sm:h-10";

/** Borda slate-500: contraste de 4,7:1 com o branco (o mínimo para borda de campo é 3:1). */
export const fieldControl =
  "h-11 w-full rounded-lg border border-slate-500 bg-white px-3 text-sm text-slate-900 sm:h-10";

export const fieldLabel = "text-sm font-medium text-slate-700";
