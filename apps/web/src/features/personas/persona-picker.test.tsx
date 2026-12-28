// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { PersonaPicker } from "./persona-picker";

describe("PersonaPicker", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("Given the personas of Tablée, when the visitor picks one under their role, then the cockpit signs in as that persona", async () => {
    answerRequestsWith(
      graphQLAnswer({
        data: {
          personas: [
            { id: "am-1", name: "Camille Laurent", role: "ACCOUNT_MANAGER" },
            { id: "tl-1", name: "Claire Dubois", role: "TEAM_LEAD" },
          ],
        },
      }),
    );
    const onPick = vi.fn();
    renderView(<PersonaPicker onPick={onPick} />);

    await screen.findByRole("button", { name: "Claire Dubois" });
    const teamLeads = screen.getByRole("region", { name: "Team leads" });
    fireEvent.click(
      within(teamLeads).getByRole("button", { name: "Claire Dubois" }),
    );

    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tl-1", name: "Claire Dubois" }),
    );
  });
});
