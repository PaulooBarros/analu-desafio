"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import { systemNow } from "@/lib/clock";
import { createFakeApi } from "@/lib/fake-api";
import { AgendaScreen } from "./agenda-screen";

/** Liga a tela às peças de verdade: a API fake e o relógio do navegador. */
export function AgendaApp() {
  // Só renderiza no navegador. No servidor (e no build), use(browser()) suspende e o HTML leva
  // o fallback do <Suspense> da rota. Sem isso, o HTML sairia com o "hoje" do momento do build;
  // aberto em outro dia (ou com o relógio fixo dos testes e2e), o navegador calcularia outro
  // "hoje" e o React acusaria erro de hidratação.
  use(browser("A agenda depende do relógio do navegador e da API fake, que mora nele."));

  // useState: a API fake (com os dados em memória) é criada uma vez por aba, não a cada render.
  // API e tela usam o mesmo relógio, para concordarem sobre o que é "hoje".
  const [api] = useState(() => createFakeApi({ now: systemNow }));

  return <AgendaScreen api={api} now={systemNow} />;
}
