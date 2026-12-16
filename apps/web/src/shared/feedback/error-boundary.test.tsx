// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./error-boundary";

let isBroken = true;

const RestaurantCard = () => {
  if (isBroken) {
    throw new Error("A card that cannot render");
  }
  return <p>Le Comptoir</p>;
};

const renderPage = () =>
  render(
    <main>
      <h1>Yanis Benali</h1>
      <ErrorBoundary
        fallback={(reset) => (
          <button type="button" onClick={reset}>
            Retry
          </button>
        )}
      >
        <RestaurantCard />
      </ErrorBoundary>
    </main>,
  );

beforeEach(() => {
  isBroken = true;
  // React and the boundary report the crash to the console: expected here.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Error boundary", () => {
  it("Given a view that crashes while rendering, when the page renders, then the fallback replaces the view and the rest of the page stays", () => {
    renderPage();

    expect(screen.getByRole("button", { name: "Retry" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Yanis Benali" })).toBeDefined();
    expect(screen.queryByText("Le Comptoir")).toBeNull();
  });

  it("Given a crashed view that can render again, when the visitor retries, then the view comes back", () => {
    renderPage();
    isBroken = false;

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(screen.getByText("Le Comptoir")).toBeDefined();
  });
});
