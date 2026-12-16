import { MantineProvider } from "@workspace/ui/core";
import { Notifications } from "@workspace/ui/notifications";
import "@workspace/ui/styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cssVariablesResolver, theme } from "@workspace/ui/theme";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import { ErrorBoundary } from "./shared/feedback/error-boundary";
import { AppCrash } from "./shared/feedback/feedback";
import { I18nProvider } from "./shared/i18n/i18n";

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
          <Notifications position="bottom-right" />
          <I18nProvider>
            {/* The last net: a crash outside a view replaces the cockpit, not the page with white. */}
            <ErrorBoundary fallback={() => <AppCrash />}>
              <App />
            </ErrorBoundary>
          </I18nProvider>
        </MantineProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
