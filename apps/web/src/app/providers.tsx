"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState, type ReactNode } from "react";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // Uma nova tentativa automática (o padrão são 3): a API fake falha 15% das vezes, e
      // com 3 tentativas o erro quase nunca apareceria. Com 1, a falha some na maioria das
      // vezes, mas o estado de erro ainda dá as caras.
      queries: { retry: 1 },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  // useState: o QueryClient (e o cache dele) é criado uma vez, não a cada render.
  const [queryClient] = useState(createQueryClient);

  return (
    // NuqsAdapter: liga o estado guardado na URL (filtros da agenda) ao roteador do Next.
    <NuqsAdapter>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NuqsAdapter>
  );
}
