"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useState } from "react";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000, // 30 seconds
            gcTime: 5 * 60 * 1000, // 5 minutes
            retry: 1,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/*
       * ReactQueryDevtools oculto no mobile via CSS.
       * O botão flutuante cobre elementos importantes em telas pequenas,
       * especialmente o bottom nav e botões de ação do PDV.
       * Em produção nunca é renderizado (NODE_ENV !== "development").
       */}
      {process.env.NODE_ENV === "development" && (
        <div className="hidden md:block">
          <ReactQueryDevtools
            initialIsOpen={false}
            buttonPosition="bottom-right"
          />
        </div>
      )}
    </QueryClientProvider>
  );
}
