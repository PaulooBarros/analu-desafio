import { Suspense } from "react";
import { AgendaApp } from "@/features/agenda/agenda-app";
import { LoadingState } from "@/features/agenda/components/agenda-states";

export default function Page() {
  return (
    // O fallback é o que vai no HTML do servidor: a agenda só aparece no navegador.
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
          <LoadingState />
        </main>
      }
    >
      <AgendaApp />
    </Suspense>
  );
}
