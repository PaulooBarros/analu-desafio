"use client";

import { useState } from "react";
import { systemNow } from "@/lib/clock";
import { createFakeApi } from "@/lib/fake-api";
import { AgendaScreen } from "./agenda-screen";

/** Liga a tela às peças de verdade: a API fake e o relógio do navegador. */
export function AgendaApp() {
  // useState: a API fake (com os dados em memória) é criada uma vez por aba, não a cada render.
  // API e tela usam o mesmo relógio, para concordarem sobre o que é "hoje".
  const [api] = useState(() => createFakeApi({ now: systemNow }));

  return <AgendaScreen api={api} now={systemNow} />;
}
