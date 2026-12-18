"use client";

import dynamic from "next/dynamic";
import { LoadingState } from "./components/agenda-states";

// A agenda só é renderizada no navegador (ssr: false). Ela depende do relógio do navegador
// (o que é "hoje") e dos dados da API fake, que moram nele. Renderizada no servidor, sairia
// com o "hoje" do momento do build; aberta em outro dia (ou com o relógio fixo dos testes
// e2e), o HTML e o navegador discordariam e o React acusaria erro de hidratação.
const AgendaApp = dynamic(() => import("./agenda-app").then((module) => module.AgendaApp), {
  ssr: false,
  loading: () => (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <LoadingState />
    </main>
  ),
});

export function AgendaPage() {
  return <AgendaApp />;
}
