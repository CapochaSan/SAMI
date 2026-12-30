"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { createSamiQueryClient } from "./sami-query-client";

export function SamiQueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createSamiQueryClient());

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
