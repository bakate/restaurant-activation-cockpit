import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MantineProvider } from "@workspace/ui/core";
import { Notifications, notifications } from "@workspace/ui/notifications";
import { theme } from "@workspace/ui/theme";
import type { ReactNode } from "react";
import { vi } from "vitest";

import { I18nProvider } from "#src/shared/i18n/i18n.tsx";

// A view as the visitor gets it: the cockpit's providers, French by default, no retry behind
// their back, and no toast or stored locale left by the previous test (Mantine keeps its toasts
// in a global store).
export const renderView = (view: ReactNode) => {
  notifications.clean();
  localStorage.clear();
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MantineProvider theme={theme}>
        <Notifications />
        <I18nProvider>{view}</I18nProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );
};

// The network edge: each call to the API gets the next answer.
export const answerRequestsWith = (
  ...answers: ReadonlyArray<() => Response>
) => {
  const fetch = vi.fn();
  for (const answer of answers) {
    fetch.mockImplementationOnce(async () => answer());
  }
  vi.stubGlobal("fetch", fetch);
};

export const graphQLAnswer = (body: unknown) => () =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

export const networkDown = () => {
  throw new TypeError("Failed to fetch");
};
