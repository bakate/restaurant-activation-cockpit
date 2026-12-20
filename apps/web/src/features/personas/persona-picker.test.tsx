// @vitest-environment jsdom
import { act, cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { wakeUpNoticeDelayMs } from "../../shared/feedback/api-wake-up";
import { renderView } from "../../test/render-view";
import { PersonaPicker } from "./persona-picker";

// Render's free plan holds the first request while the sleeping API starts.
const apiAsleep = () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
};

describe("PersonaPicker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiAsleep();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("Given a sleeping API, when the picker has waited less than a few seconds, then the visitor sees the personas loading, not a wake-up notice", () => {
    renderView(<PersonaPicker onPick={() => undefined} />);

    expect(
      screen.getByRole("generic", { name: "Chargement en cours" }),
    ).toBeTruthy();
    expect(screen.queryByText("Le serveur de démo se réveille")).toBeNull();
  });

  it("Given a sleeping API, when the personas take more than a few seconds, then the visitor reads that the demo server is waking up and for how long", async () => {
    renderView(<PersonaPicker onPick={() => undefined} />);

    await act(() => vi.advanceTimersByTimeAsync(wakeUpNoticeDelayMs + 2000));

    expect(screen.getByRole("status").textContent).toContain(
      "Le serveur de démo se réveille",
    );
    expect(screen.getByText("Réveil en cours depuis 5 s")).toBeTruthy();
  });
});
