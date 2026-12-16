import { MantineProvider } from "@workspace/ui/core";
import "@workspace/ui/styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cssVariablesResolver, theme } from "@workspace/ui/theme";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";

// The data changes once a night: a view fetched once stays fresh for the visit.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

const rootElement = document.querySelector("#app");

if (rootElement === null) {
  document.body.textContent = "Application root not found.";
} else {
  createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <MantineProvider
          theme={theme}
          cssVariablesResolver={cssVariablesResolver}
          defaultColorScheme="auto"
        >
          <App />
        </MantineProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
